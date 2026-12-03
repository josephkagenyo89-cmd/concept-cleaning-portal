import { createClient } from "npm:@supabase/supabase-js@2";
const allowedOrigins=(Deno.env.get("WEBSITE_ALLOWED_ORIGINS")??"https://concept-cleaning-kenya.lovable.app,https://conceptcleaningservices.co.ke,https://www.conceptcleaningservices.co.ke,http://localhost:8080,http://127.0.0.1:8080").split(",").map(v=>v.trim()).filter(Boolean);
const cors=(origin:string|null)=>({"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Origin":origin&&allowedOrigins.includes(origin)?origin:"","Vary":"Origin"});
const respond=(body:unknown,status:number,origin:string|null)=>new Response(JSON.stringify(body),{status,headers:{...cors(origin),"Content-Type":"application/json","Cache-Control":"no-store"}});
async function hashIp(ip:string,secret:string){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(ip));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req)=>{
 const origin=req.headers.get("Origin");if(origin&&!allowedOrigins.includes(origin))return respond({error:"Origin not allowed"},403,origin);
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)});if(req.method!=="POST")return respond({error:"Method not allowed"},405,origin);
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!key)return respond({error:"Enquiry service is temporarily unavailable"},503,origin);
 const secret=Deno.env.get("GUEST_REQUEST_RATE_LIMIT_SECRET"),ip=req.headers.get("cf-connecting-ip")?.trim();
 if(!secret||secret.length<32||!ip||ip.length>64||/[\\s,]/.test(ip))return respond({error:"Request protection is temporarily unavailable"},503,origin);
 const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:allowed,error:limitError}=await admin.rpc("consume_guest_service_request_rate_limit",{p_ip_hash:await hashIp(ip,secret),p_max_requests:5,p_window_seconds:900});
 if(limitError)return respond({error:"Enquiry service is temporarily unavailable"},503,origin);if(allowed!==true)return respond({error:"Too many requests. Please wait 15 minutes before trying again."},429,origin);
 const raw=await req.text();if(raw.length>24000)return respond({error:"Enquiry is too large"},413,origin);
 let payload:any;try{payload=JSON.parse(raw);}catch{return respond({error:"Invalid enquiry"},400,origin);}
 if(!payload||typeof payload!=="object"||Array.isArray(payload))return respond({error:"Invalid enquiry"},400,origin);
 if(typeof payload.company_website==="string"&&payload.company_website.trim())return respond({success:true},200,origin);
 const required=["contact_name","company_name","phone","location"];
 if(required.some(k=>typeof payload[k]!=="string"||!payload[k].trim()))return respond({error:"Name, business, phone and location are required"},400,origin);
 for(const [k,max] of Object.entries({contact_name:120,company_name:160,phone:40,location:500,email:254,additional_notes:4000,challenges:1000}))if(typeof payload[k]==="string"&&payload[k].length>max)return respond({error:"A field exceeds the allowed length"},400,origin);
 if(typeof payload.email==="string"&&payload.email.trim()&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(payload.email))return respond({error:"Enter a valid email address"},400,origin);
 if(!["one_time","recurring_contract","concierge_management"].includes(payload.engagement_type))return respond({error:"Select a valid engagement option"},400,origin);
 if(!Array.isArray(payload.services)||payload.services.length<1||payload.services.length>12||payload.services.some((v:any)=>typeof v!=="string"||!v.trim()||v.length>120))return respond({error:"Select at least one valid service requirement"},400,origin);
 const {data,error}=await admin.rpc("submit_commercial_enquiry",{p_payload:{
  contact_name:payload.contact_name,company_name:payload.company_name,email:payload.email??null,phone:payload.phone,location:payload.location,
  engagement_type:payload.engagement_type,property_type:payload.property_type??null,building_size:payload.building_size??null,
  floors:payload.floors??null,services:payload.services,preferred_date:payload.preferred_date??null,schedule:payload.schedule??null,
  frequency:payload.frequency??null,contract_duration:payload.contract_duration??null,current_team:payload.current_team??null,
  staff_provision:payload.staff_provision??null,supervisor:payload.supervisor??null,locations_count:payload.locations_count??null,
  challenges:payload.challenges??null,additional_notes:payload.additional_notes??null
 }});
 if(error)return respond({error:/required|valid|Select|shorten|too long/i.test(error.message)?error.message:"Unable to submit enquiry. Please try again."},400,origin);
 return respond({success:true,enquiry_id:data},201,origin);
});
