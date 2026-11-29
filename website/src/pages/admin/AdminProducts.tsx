import { useEffect, useState, type ChangeEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Plus, Pencil, Trash2, Save, X, Upload } from "lucide-react";
import { compressImageUnderLimit, MAX_IMAGE_BYTES } from "../../../../src/lib/compress-image";

interface Product {
  id: string;
  sku: string | null;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  image_url: string | null;
  image_urls: string[];
  category: string | null;
  stock_quantity: number;
  track_inventory: boolean;
  is_active: boolean;
  sort_order: number;
}

type ProductDraft = Omit<Product, "id">;

const empty: ProductDraft = {
  sku: "",
  name: "",
  slug: "",
  description: "",
  price: 0,
  image_url: null,
  image_urls: [],
  category: "Cleaning",
  stock_quantity: 0,
  track_inventory: true,
  is_active: false,
  sort_order: 0,
};

const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const AdminProducts = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [editing, setEditing] = useState<ProductDraft & { id: string } | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  const load = async () => {
    const { data, error } = await supabase.from("shop_products").select("*").order("sort_order");
    if (error) {
      toast({ title: "Could not load products", description: error.message, variant: "destructive" });
      return;
    }
    setProducts((data as Product[]) ?? []);
  };

  useEffect(() => { void load(); }, []);

  const uploadImage = async (file: File, prefix: string) => {
    const compressed = await compressImageUnderLimit(file, MAX_IMAGE_BYTES);
    if (compressed.size > MAX_IMAGE_BYTES) throw new Error("Image exceeds the 10 KB upload limit.");
    const path = `${prefix}-${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage.from("shop-product-images").upload(path, compressed, {
      contentType: "image/webp",
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw error;
    return supabase.storage.from("shop-product-images").getPublicUrl(path).data.publicUrl;
  };

  const handleMainImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const url = await uploadImage(file, "product");
      setEditing((current) => current ? { ...current, image_url: url } : current);
      toast({ title: "Image compressed and uploaded", description: "Stored image is 10 KB or smaller." });
    } catch (error) {
      toast({ title: "Image upload failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleExtraImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !editing) return;
    if (editing.image_urls.length >= 5) {
      toast({ title: "Maximum of 5 additional images", variant: "destructive" });
      event.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const url = await uploadImage(file, "product-gallery");
      setEditing((current) => current ? { ...current, image_urls: [...current.image_urls, url] } : current);
      toast({ title: "Image compressed and uploaded", description: "Stored image is 10 KB or smaller." });
    } catch (error) {
      toast({ title: "Image upload failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.name.trim()) {
      toast({ title: "Product name is required", variant: "destructive" });
      return;
    }
    const payload = {
      sku: editing.sku?.trim() || null,
      name: editing.name.trim(),
      slug: slugify(editing.slug || editing.name),
      description: editing.description?.trim() || null,
      price: Math.max(0, Number(editing.price) || 0),
      image_url: editing.image_url || null,
      image_urls: editing.image_urls.filter(Boolean),
      category: editing.category?.trim() || null,
      stock_quantity: Math.max(0, Math.floor(Number(editing.stock_quantity) || 0)),
      track_inventory: editing.track_inventory,
      is_active: editing.is_active,
      sort_order: Number(editing.sort_order) || 0,
    };

    const result = isNew
      ? await supabase.from("shop_products").insert(payload)
      : await supabase.from("shop_products").update(payload).eq("id", editing.id);

    if (result.error) {
      toast({ title: "Could not save product", description: result.error.message, variant: "destructive" });
      return;
    }
    toast({ title: isNew ? "Draft product created" : "Product updated" });
    setEditing(null);
    setIsNew(false);
    void load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("shop_products").delete().eq("id", id);
    if (error) {
      toast({ title: "Could not delete product", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Product deleted" });
    void load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">Shop Products</h2>
          <p className="text-xs text-muted-foreground">New products start inactive until reviewed and approved.</p>
        </div>
        <Button size="sm" onClick={() => { setEditing({ id: "", ...empty }); setIsNew(true); }}>
          <Plus className="w-4 h-4 mr-1" /> Add Product
        </Button>
      </div>

      {editing && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">{isNew ? "New Draft Product" : "Edit Product"}</CardTitle>
            <button onClick={() => { setEditing(null); setIsNew(false); }} className="p-1 rounded hover:bg-muted">
              <X className="w-4 h-4" />
            </button>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="Product name" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value, slug: editing.slug || slugify(e.target.value) })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input placeholder="SKU (optional)" value={editing.sku ?? ""} onChange={(e) => setEditing({ ...editing, sku: e.target.value })} />
              <Input placeholder="Category" value={editing.category ?? ""} onChange={(e) => setEditing({ ...editing, category: e.target.value })} />
              <Input placeholder="Slug" value={editing.slug} onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })} />
              <Input type="number" min="0" placeholder="Proposed price (KES)" value={editing.price} onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })} />
              <Input type="number" min="0" placeholder="Stock quantity" value={editing.stock_quantity} onChange={(e) => setEditing({ ...editing, stock_quantity: Number(e.target.value) })} />
              <Input type="number" placeholder="Sort order" value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} />
            </div>
            <textarea className="w-full rounded-md border bg-background p-3 text-sm" rows={3} placeholder="Description and product details" value={editing.description ?? ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />

            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">Product images</p>
              <p className="text-xs text-muted-foreground">Every uploaded image is converted to WebP and capped at 10 KB.</p>
              <label className="block text-sm">Main image
                <Input className="mt-1" type="file" accept="image/*" onChange={handleMainImage} disabled={uploading} />
              </label>
              {editing.image_url && <img src={editing.image_url} alt="Product preview" className="h-24 w-24 rounded-md object-cover" />}
              <label className="block text-sm">Add gallery image ({editing.image_urls.length}/5)
                <Input className="mt-1" type="file" accept="image/*" onChange={handleExtraImage} disabled={uploading || editing.image_urls.length >= 5} />
              </label>
              <div className="flex flex-wrap gap-2">
                {editing.image_urls.map((url, index) => (
                  <div key={url} className="relative">
                    <img src={url} alt={`Product image ${index + 1}`} className="h-20 w-20 rounded object-cover" />
                    <button type="button" className="absolute -right-2 -top-2 rounded-full bg-background p-1 shadow" onClick={() => setEditing({ ...editing, image_urls: editing.image_urls.filter((_, i) => i !== index) })}><X className="h-3 w-3" /></button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.track_inventory} onChange={(e) => setEditing({ ...editing, track_inventory: e.target.checked })} /> Track inventory</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> Active (publish to shop)</label>
            </div>
            <Button onClick={save} disabled={uploading}><Save className="w-4 h-4 mr-1" /> Save Product</Button>
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {products.map((product) => (
          <div key={product.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{product.name}</p>
              <p className="text-xs text-muted-foreground">
                KES {Number(product.price).toLocaleString()} · Stock {product.stock_quantity} · {product.is_active ? "Active" : "Draft / inactive"}
              </p>
            </div>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" onClick={() => { setEditing({ ...product, image_urls: product.image_urls ?? [] }); setIsNew(false); }}><Pencil className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" onClick={() => void remove(product.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminProducts;
