import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Button, Card, Field, Input, Notice, Select, Textarea } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';
import { CAMIGUIN_BARANGAYS, CAMIGUIN_MUNICIPALITIES } from '../lib/barangays';
import { getSignedUploadUrl, getOptimizedUrl } from '../lib/cloudinary';
import type { Product, ProductCondition } from '../types';

export function SellerProductEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { products, categories, addProduct, updateProduct, seller, showToast, user } = useApp();

  const editing = id ? products.find((product) => product.id === id) : undefined;

  const [title, setTitle] = useState(editing?.title ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [price, setPrice] = useState(editing ? String(editing.price) : '');
  const [stock, setStock] = useState(editing ? String(editing.stock) : '10');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? categories[0]?.id ?? '');
  const [condition, setCondition] = useState<ProductCondition>(editing?.condition ?? 'new');
      const [location, setLocation] = useState(editing?.location ?? seller?.location ?? 'Mambajao, Camiguin');
    const [barangay, setBarangay] = useState(editing?.barangay ?? seller?.barangay ?? '');
  const [photo, setPhoto] = useState<string>(editing?.photos[0] ?? '');
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const isSeller = user?.role === 'seller';

  const pickPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file (JPEG, PNG or WebP).');
      return;
    }
    setError(null);
    setUploadStatus('uploading');

    // Show local preview immediately
    const previewUrl = URL.createObjectURL(file);
    setPhoto(previewUrl);

    try {
      const { uploadUrl, uploadPreset, folder } = await getSignedUploadUrl({
        folder: 'camiguin-market',
        uploadPreset: 'camiguin_market_products',
      });

      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', uploadPreset);
      if (folder) formData.append('folder', folder);

      const uploadResponse = await fetch(uploadUrl, {
        method: 'POST',
        body: formData,
      });

      if (!uploadResponse.ok) {
        const errText = await uploadResponse.text();
        throw new Error(`Cloudinary upload failed: ${errText}`);
      }

      const result = await uploadResponse.json();
      const publicId = result.public_id || `camiguin-market/${Date.now()}`;
      const cloudinaryUrl = getOptimizedUrl(publicId, { width: 400, quality: 80 });

      setPhoto(cloudinaryUrl);
      setUploadStatus('success');
      showToast('Product photo uploaded to Cloudinary', 'success');
    } catch (err: any) {
      setError(err.message || 'Cloudinary upload failed');
      setUploadStatus('error');
      showToast('Cloudinary upload error: ' + (err.message || ''));
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const priceValue = Number(price);
    const stockValue = Number(stock);

    if (title.trim().length < 4) {
      setError('Give the product a clear title (at least 4 characters).');
      return;
    }
    if (description.trim().length < 20) {
      setError('Add a short description so buyers know what they are getting.');
      return;
    }
    if (!Number.isFinite(priceValue) || priceValue <= 0) {
      setError('Enter a price greater than zero.');
      return;
    }
    if (!Number.isInteger(stockValue) || stockValue < 0) {
      setError('Stock must be a whole number.');
      return;
    }
    if (!categoryId) {
      setError('Choose a category.');
      return;
    }

    const photos = photo ? [photo] : [];

    if (editing) {
      const patch: Partial<Product> = {
        title: title.trim(),
        description: description.trim(),
        price: priceValue,
        stock: stockValue,
        categoryId,
        condition,
        location,
        barangay: barangay || editing.barangay || '',
        photos: photos.length > 0 ? photos : editing.photos,
      };
      updateProduct(editing.id, patch);
      showToast('Listing updated', 'success');
    } else {
      addProduct({
        title: title.trim(),
        description: description.trim(),
        price: priceValue,
        stock: stockValue,
        categoryId,
        condition,
        location,
        barangay,
        photos,
      });
      showToast('Product created — photo uploaded', 'success');
    }
    navigate('/seller');
  };

  if (!isSeller) {
    return (
      <Page header={<AppHeader title="Product editor" back />}>
        <Notice tone="warning" icon="lock">
          A seller account is required to create listings. Open the seller demo from the dashboard first.
        </Notice>
        <Button variant="ocean" block onClick={() => navigate('/seller')}>
          Go to seller dashboard
        </Button>
      </Page>
    );
  }

  return (
    <Page header={<AppHeader title={editing ? 'Edit listing' : 'New listing'} back />}>
      <form className="stack" onSubmit={submit}>
        <Card>
          <p className="h3" style={{ marginBottom: 12 }}>
            Photos
          </p>
          <label className="photo-drop" style={{ cursor: 'pointer' }}>
            {photo ? (
              <img
                src={photo}
                alt="Product preview"
                style={{ width: '100%', maxHeight: 190, objectFit: 'cover', borderRadius: 10 }}
              />
            ) : (
              <>
                <Icon name="camera" size={24} />
                <strong>Add a product photo</strong>
                <span>JPEG, PNG or WebP · up to 25 MB</span>
              </>
            )}
            <input type="file" accept="image/*" onChange={pickPhoto} style={{ display: 'none' }} />
          </label>
          <p className="tiny" style={{ marginTop: 8 }}>
            {uploadStatus === 'uploading' && 'Uploading to Cloudinary…'}
            {uploadStatus === 'success' && 'Photo uploaded to Cloudinary successfully.'}
            {uploadStatus === 'error' && (
              <span style={{ color: 'var(--danger)' }}>Cloudinary upload failed. Check VITE_CLOUDINARY_* env vars.</span>
            )}
            {uploadStatus === 'idle' && 'Click to add a product photo (JPEG, PNG or WebP).'}
          </p>
        </Card>

        <Card>
          <div className="stack stack--sm">
            <Field label="Product title" htmlFor="product-title">
              <Input
                id="product-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Sweet Camiguin Lanzones — 1kg"
              />
            </Field>

            <Field label="Description" hint="What makes it special? Size, weight, pickup notes." htmlFor="product-description">
              <Textarea
                id="product-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Freshly harvested from our farm in Mambajao…"
              />
            </Field>

            <div className="grid-2">
              <Field label="Price (₱)" htmlFor="product-price">
                <Input
                  id="product-price"
                  type="number"
                  min={1}
                  step="1"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="180"
                />
              </Field>
              <Field label="Stock" htmlFor="product-stock">
                <Input
                  id="product-stock"
                  type="number"
                  min={0}
                  step="1"
                  value={stock}
                  onChange={(event) => setStock(event.target.value)}
                />
              </Field>
            </div>

            <Field label="Category" htmlFor="product-category">
              <Select
                id="product-category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Condition" htmlFor="product-condition">
              <Select
                id="product-condition"
                value={condition}
                onChange={(event) => setCondition(event.target.value as ProductCondition)}
              >
                <option value="new">New</option>
                <option value="used">Used</option>
                <option value="refurbished">Refurbished</option>
              </Select>
            </Field>

            <Field label="Pickup area" hint="Exact map pin arrives in Part 10." htmlFor="product-location">
              <Input
                id="product-location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="Barangay, municipality"
              />
            </Field>

            <Field label="Barangay" htmlFor="product-barangay">
              <select
                id="product-barangay"
                value={barangay}
                onChange={(event) => setBarangay(event.target.value)}
                style={{ width: '100%', minHeight: 34, padding: '4px 8px', fontSize: 12 }}
              >
                <option value="">All barangays</option>
                {CAMIGUIN_MUNICIPALITIES.map((muni) => (
                  <optgroup key={muni} label={muni}>
                    {CAMIGUIN_BARANGAYS[muni].map((brgy) => (
                      <option key={`${muni}-${brgy}`} value={brgy}>
                        {brgy}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
          </div>
        </Card>

        {error ? <Notice tone="danger">{error}</Notice> : null}

        <Button type="submit" variant="accent" size="lg" block>
          <Icon name="check" size={18} />
          {editing ? 'Save changes' : 'Publish listing'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => navigate('/seller')}>
          Cancel
        </Button>
      </form>
    </Page>
  );
}
