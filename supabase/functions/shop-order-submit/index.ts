import { createClient } from "npm:@supabase/supabase-js@2";
const allowedOrigins=(Deno.env.get("WEBSITE_ALLOWED_ORIGINS")??"https://concept-cleaning-kenya.lovable.app,https://conceptcleaningservices.co.ke,https://www.conceptcleaningservices.co.ke,http://localhost:8080,http://127.0.0.1:8080").split(",").map(v=>v.trim()).filter(Boolean);
const cors=(origin:string|null)=>({"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Origin":origin&&allowedOrigins.includes(origin)?origin:"","Vary":"Origin"});
const respond=(body:unknown,status:number,origin:string|null)=>new Response(JSON.stringify(body),{status,headers:{...cors(origin),"Content-Type":"application/json","Cache-Control":"no-store"}});\nasync function hashIp(ip:string,secret:string){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(ip));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");}

Deno.serve(async(req)=>{
 const origin=req.headers.get("Origin"); if(origin&&!allowedOrigins.includes(origin))return respond({error:"Origin not allowed"},403,origin);
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)}); if(req.method!=="POST")return respond({error:"Method not allowed"},405,origin);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anonKey=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!serviceKey||!anonKey)return respond({error:"Order service is temporarily unavailable"},503,origin);
 const raw=await req.text(); if(raw.length>24000)return respond({error:"Order request is too large"},413,origin);
 let payload:Record<string,any>; try{payload=JSON.parse(raw);}catch{return respond({error:"Invalid request body"},400,origin);}
 if(!payload||typeof payload!=="object"||Array.isArray(payload))return respond({error:"Invalid request body"},400,origin);
 if(["customer_name","customer_phone","delivery_address"].some(k=>typeof payload[k]!=="string"||!payload[k].trim()))return respond({error:"Name, phone and delivery address are required"},400,origin);
 if(payload.customer_name.trim().length>160||payload.customer_phone.trim().length>40||payload.delivery_address.trim().length>500||(typeof payload.customer_email==="string"&&payload.customer_email.length>254)||(typeof payload.delivery_instructions==="string"&&payload.delivery_instructions.length>1000))return respond({error:"A customer field exceeds the allowed length"},400,origin);
 if(typeof payload.idempotency_key!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.idempotency_key))return respond({error:"Invalid order submission key. Refresh and try again."},400,origin);
 if(!Array.isArray(payload.items)||payload.items.length<1||payload.items.length>40)return respond({error:"Select between 1 and 40 products"},400,origin);
 const seen=new Set<string>(); for(const item of payload.items){if(!item||typeof item!=="object"||typeof item.product_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.product_id)||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>999||seen.has(item.product_id))return respond({error:"Each product must be valid, unique and have a quantity from 1 to 999"},400,origin);seen.add(item.product_id);}
 let userId:string|null=null; const auth=req.headers.get("Authorization")??""; const token=auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
 if(token&&token!==anonKey){const authClient=createClient(url,anonKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});const {data,error}=await authClient.auth.getUser(token);if(error||!data.user)return respond({error:"Your session is invalid. Sign in again."},401,origin);userId=data.user.id;}
 const admin=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
 const rateSecret=Deno.env.get("GUEST_REQUEST_RATE_LIMIT_SECRET"),clientIp=req.headers.get("cf-connecting-ip")?.trim();
 if(!rateSecret||rateSecret.length<32||!clientIp||clientIp.length>64||/[\\s,]/.test(clientIp))return respond({error:"Order protection is temporarily unavailable"},503,origin);
 const {data:allowed,error:limitError}=await admin.rpc("consume_guest_service_request_rate_limit",{p_ip_hash:await hashIp(clientIp,rateSecret),p_max_requests:5,p_window_seconds:900});
 if(limitError)return respond({error:"Order service is temporarily unavailable"},503,origin);
 if(allowed!==true)return respond({error:"Too many order attempts. Please wait 15 minutes before trying again."},429,origin);
 const {data,error}=await admin.rpc("submit_shop_order",{p_payload:payload,p_user_id:userId});
 if(error){const safe=/required|Invalid|unavailable|Insufficient stock|Select between|quantity|field|changed while/i.test(error.message);return respond({error:safe?error.message:"Unable to place your order. Please try again."},safe?400:500,origin);}
 return respond({success:true,...data},201,origin);
});
