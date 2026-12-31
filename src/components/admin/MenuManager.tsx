import React, { useState } from 'react';
import { Clock, Edit3, Plus, Trash2, Upload, X } from 'lucide-react';
import type {
  AdminRole,
  Category,
  CategorySlug,
  CustomizationKind,
  Product,
  ProductTag,
  ProductVariant,
} from '../../types.ts';
import { formatINR } from '../../lib/format.ts';
import { FoodImage, VegMark } from '../VegMark.tsx';

interface MenuManagerProps {
  categories: Category[];
  products: Product[];
  role: AdminRole;
  onRefresh: () => Promise<void>;
}

const ALL_TAGS: ProductTag[] = [
  'Bestseller',
  'Fresh Juice',
  'Gift Box',
  'Sugar-Free',
  'Fresh Today',
  'Eggless',
  'Festive',
];

export const MenuManager: React.FC<MenuManagerProps> = ({
  categories,
  products,
  role,
  onRefresh,
}) => {
  const canEdit = role === 'owner';
  const [selectedSlug, setSelectedSlug] = useState<CategorySlug>(
    categories[0]?.slug || 'desserts-sweets'
  );
  const [editing, setEditing] = useState<Product | null>(null);
  const [showModal, setShowModal] = useState(false);

  // CRUD fields
  const [name, setName] = useState('');
  const [catSlug, setCatSlug] = useState<CategorySlug>('desserts-sweets');
  const [price, setPrice] = useState('180');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [isVeg, setIsVeg] = useState(true);
  const [kind, setKind] = useState<CustomizationKind>('weight');
  const [tags, setTags] = useState<ProductTag[]>(['Fresh Today']);
  const [variants, setVariants] = useState<ProductVariant[]>([
    { id: 'v-250', label: '250g', price: 180, inStock: true },
  ]);

  const activeCategory = categories.find((c) => c.slug === selectedSlug);
  const visibleProducts = products.filter((p) => p.categorySlug === selectedSlug);

  const toggleItemStock = async (prod: Product) => {
    await fetch(`/api/products/${prod.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inStock: !prod.inStock }),
    });
    await onRefresh();
  };

  const toggleVariantStock = async (prod: Product, variant: ProductVariant) => {
    await fetch(`/api/products/${prod.id}/variants/${variant.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inStock: variant.inStock === false }),
    });
    await onRefresh();
  };

  const updateCategoryTiming = async (
    cat: Category,
    patch: Partial<Pick<Category, 'timingEnabled' | 'openTime' | 'closeTime'>>
  ) => {
    await fetch(`/api/categories/${cat.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    await onRefresh();
  };

  const openNew = () => {
    setEditing(null);
    setName('');
    setCatSlug(selectedSlug);
    setPrice('200');
    setDescription('');
    setImage(activeCategory?.image || '');
    setIsVeg(true);
    setKind(selectedSlug === 'drinks-juice-bar' ? 'juice' : selectedSlug === 'special-cakes' ? 'cake' : 'weight');
    setTags(['Fresh Today']);
    setVariants([
      { id: 'v-1', label: '250g', price: 200, inStock: true },
      { id: 'v-2', label: '500g', price: 380, inStock: true },
    ]);
    setShowModal(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setCatSlug(p.categorySlug);
    setPrice(String(p.price));
    setDescription(p.description);
    setImage(p.image);
    setIsVeg(p.isVeg);
    setKind(p.customizationKind);
    setTags(p.tags);
    setVariants(p.variants.map((v) => ({ ...v, inStock: v.inStock !== false })));
    setShowModal(true);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Math.max(1, Number(price) || 100);
    const cleanedVariants = variants
      .filter((v) => v.label.trim())
      .map((v, idx) => ({
        ...v,
        id: v.id || `v-${idx + 1}`,
        price: Math.max(1, Number(v.price) || numericPrice),
        inStock: v.inStock !== false,
      }));
    const payload = {
      name: name.trim(),
      categorySlug: catSlug,
      price: cleanedVariants[0]?.price || numericPrice,
      description: description.trim(),
      image: image.trim() || activeCategory?.image,
      isVeg,
      customizationKind: kind,
      tags,
      variants:
        cleanedVariants.length > 0
          ? cleanedVariants
          : [{ id: 'v-std', label: 'Standard', price: numericPrice, inStock: true }],
    };

    const url = editing ? `/api/products/${editing.id}` : '/api/products';
    const method = editing ? 'PATCH' : 'POST';
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setShowModal(false);
    await onRefresh();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/products/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Menu & Inventory</h1>
          <p className="text-xs text-slate-500">
            {canEdit
              ? 'Manage pricing, variants, category day-parting windows, and live stock.'
              : 'Kitchen Manager View — toggle item & variant stock availability only.'}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Menu Item
          </button>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left category rail */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-200 bg-white overflow-hidden h-fit">
          <div className="border-b border-slate-100 px-4 py-3 text-xs font-bold text-slate-700 bg-slate-50">
            Categories ({categories.length})
          </div>
          <nav className="divide-y divide-slate-100">
            {categories.map((cat) => {
              const count = products.filter((p) => p.categorySlug === cat.slug).length;
              const active = cat.slug === selectedSlug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedSlug(cat.slug)}
                  className={`flex w-full items-center justify-between px-4 py-3 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F172A] text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate pr-2">{cat.name}</span>
                  <span
                    className={`font-mono tabular-nums ${
                      active ? 'text-[#FBBF24]' : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right product list + category day-parting */}
        <div className="lg:col-span-9 space-y-4">
          {activeCategory && canEdit && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Clock className="h-4 w-4 text-[#D97706]" />
                <span className="font-semibold">Category Timings (Day-parting):</span>
                <button
                  type="button"
                  onClick={() =>
                    updateCategoryTiming(activeCategory, {
                      timingEnabled: !activeCategory.timingEnabled,
                    })
                  }
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                    activeCategory.timingEnabled
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {activeCategory.timingEnabled ? 'Restricted Window' : 'All Day'}
                </button>
              </div>
              {activeCategory.timingEnabled && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="time"
                    value={activeCategory.openTime || '16:00'}
                    onChange={(e) =>
                      updateCategoryTiming(activeCategory, { openTime: e.target.value })
                    }
                    className="rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="time"
                    value={activeCategory.closeTime || '21:30'}
                    onChange={(e) =>
                      updateCategoryTiming(activeCategory, { closeTime: e.target.value })
                    }
                    className="rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                  />
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            {visibleProducts.map((prod) => (
              <div
                key={prod.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      <FoodImage
                        src={prod.image}
                        alt={prod.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <VegMark size="sm" />
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {prod.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 truncate max-w-md">
                        {prod.description}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        Base price: <strong className="text-slate-900">{formatINR(prod.price)}</strong>
                        {prod.tags.length > 0 ? ` · ${prod.tags.join(', ')}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleItemStock(prod)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        prod.inStock
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-red-100 text-red-700 hover:bg-red-200'
                      }`}
                    >
                      {prod.inStock ? 'In Stock' : 'Out of Stock'}
                    </button>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(prod)}
                          aria-label={`Edit ${prod.name}`}
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(prod.id)}
                          aria-label={`Delete ${prod.name}`}
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Variant-level stock toggles */}
                {prod.variants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                    <span className="text-[11px] font-medium text-slate-500 mr-1">
                      Variants:
                    </span>
                    {prod.variants.map((v) => {
                      const available = v.inStock !== false;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => toggleVariantStock(prod, v)}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                            available
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                          }`}
                        >
                          <span>{v.label}</span>
                          <span>{formatINR(v.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {showModal && canEdit && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? `Edit ${editing.name}` : 'Add New Menu Item'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Item Name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value as CategorySlug)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Base Price (₹)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as CustomizationKind)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="weight">Weight Variants (250g / 500g / 1kg)</option>
                <option value="juice">Juice Bar (Ice / Sugar)</option>
                <option value="cake">Special Cake (Eggless / Message)</option>
                <option value="standard">Standard Pack</option>
              </select>
            </div>

            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5" />
                Upload Image
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFile}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="Or paste image path/URL"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <input
                  type="checkbox"
                  checked={isVeg}
                  onChange={(e) => setIsVeg(e.target.checked)}
                />
                100% Veg
              </label>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-1.5">Badges</p>
              <div className="flex flex-wrap gap-1.5">
                {ALL_TAGS.map((t) => {
                  const active = tags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setTags((prev) =>
                          prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
                        )
                      }
                      className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        active ? 'bg-[#0F172A] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">Variants</p>
                <button
                  type="button"
                  onClick={() =>
                    setVariants((prev) => [
                      ...prev,
                      { id: `v-${Date.now()}`, label: '', price: Number(price) || 100, inStock: true },
                    ])
                  }
                  className="text-xs font-semibold text-[#D97706] hover:underline cursor-pointer"
                >
                  + Add Variant
                </button>
              </div>
              {variants.map((v, idx) => (
                <div key={v.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={v.label}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                      )
                    }
                    placeholder="Label (e.g. 500g)"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    value={v.price}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, price: Number(e.target.value) } : x
                        )
                      )
                    }
                    placeholder="₹"
                    className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#D97706] px-5 py-2 text-xs font-bold text-white hover:bg-[#B45309] cursor-pointer"
              >
                {editing ? 'Save Changes' : 'Create Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
