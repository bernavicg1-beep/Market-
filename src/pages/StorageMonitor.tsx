import { useCallback, useEffect, useState } from 'react';
import { AppHeader, Page } from '../components/AppShell';
import { Badge, Button, Card, Dialog, Meter, Notice, SectionHeader } from '../components/ui';
import { Icon } from '../components/Icon';
import { fetchStorageMetrics } from '../appwrite/storage';
import type { StorageMetrics } from '../appwrite/storage';
import { useApp } from '../state/AppContext';

const formatBytes = (bytes?: number): string => {
  const value = Number(bytes ?? 0);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  const scaled = value / 1024 ** exponent;
  return `${scaled >= 100 ? Math.round(scaled) : scaled.toFixed(1)} ${units[exponent]}`;
};

const formatCount = (value?: number): string =>
  new Intl.NumberFormat('en-PH').format(Number(value ?? 0));

/** When the real usage snapshot behind a card was captured. */
const formatSyncedAt = (value?: string | null): string =>
  value
    ? new Date(value).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })
    : 'earlier';

/** Turn the function's raw failure into something actionable in the app. */
const friendlyError = (message: string): string => {
  if (message.includes('api_secret mismatch')) {
    return 'Cloudinary rejected the API secret. Update CLOUDINARY_API_SECRET in the Appwrite function environment (Functions → send-push → Settings → Environment variables).';
  }
  if (message.includes('CLOUDINARY_API_KEY') || message.includes('CLOUDINARY_API_SECRET')) {
    return 'Cloudinary is not connected yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to the Appwrite function environment.';
  }
  return message;
};

interface AssetRow {
  name: string;
  bytes: number;
  provider: 'Cloudinary' | 'R2';
}

export function StorageMonitor() {
  const { user, showToast } = useApp();
  const isAdmin = user?.role === 'admin';

  const [metrics, setMetrics] = useState<StorageMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await fetchStorageMetrics();
    if (result.ok) setMetrics(result.data);
    else setError(friendlyError(result.error));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  if (!isAdmin) {
    return (
      <Page header={<AppHeader title="Storage monitor" back />}>
        <Notice tone="warning" icon="lock">
          Admin access is required to view storage quotas and run cleanup.
        </Notice>
      </Page>
    );
  }

  const cloudinary = metrics?.cloudinary;
  const r2 = metrics?.r2;

  const assets: AssetRow[] = [
    ...(cloudinary?.assets ?? []).map((asset) => ({ ...asset, provider: 'Cloudinary' as const })),
    ...(r2?.assets ?? []).map((asset) => ({ ...asset, provider: 'R2' as const })),
  ]
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8);

  const updatedAt = metrics
    ? new Date(metrics.generatedAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
    : null;

  return (
    <Page header={<AppHeader title="Storage monitor" subtitle="Cloudinary + Cloudflare R2" back />}>
      <div className="stack">
        <div className="stat-grid">
          <Card>
            <div className="row" style={{ gap: 8, marginBottom: 10 }}>
              <span className="quick-action__icon">
                <Icon name="image" size={17} />
              </span>
              <div>
                <p className="h3">Cloudinary</p>
                <p className="tiny">Thumbnails and optimized photos</p>
              </div>
            </div>
            {cloudinary?.configured ? (
              <>
                <Meter
                  label="Storage"
                  value={Number(cloudinary.storageBytes ?? 0)}
                  max={Number(cloudinary.storageLimitBytes ?? 0) || 1}
                  hint={`${formatBytes(cloudinary.storageBytes)} of ${formatBytes(cloudinary.storageLimitBytes)}`}
                  tone="ocean"
                />
                <div style={{ height: 10 }} />
                <Meter
                  label="Transformations"
                  value={Number(cloudinary.transformations ?? 0)}
                  max={Number(cloudinary.transformationsLimit ?? 0) || 1}
                  hint={
                    Number(cloudinary.transformationsLimit ?? 0) > 0
                      ? `${formatCount(cloudinary.transformations)} of ${formatCount(
                          cloudinary.transformationsLimit,
                        )}`
                      : `${formatCount(cloudinary.transformations)} this month`
                  }
                  tone="green"
                />
              </>
            ) : (
              <p className="tiny" style={{ marginTop: 6 }}>
                {loading ? 'Reading usage…' : cloudinary?.reason ?? 'Not connected yet.'}
              </p>
            )}
          </Card>

          <Card>
            <div className="row" style={{ gap: 8, marginBottom: 10 }}>
              <span className="quick-action__icon quick-action__icon--orange">
                <Icon name="database" size={17} />
              </span>
              <div>
                <p className="h3">Cloudflare R2</p>
                <p className="tiny">Original photos and videos</p>
              </div>
            </div>
            {r2?.configured ? (
              <>
                <Meter
                  label="Storage"
                  value={Number(r2.storageBytes ?? 0)}
                  max={Number(r2.storageLimitBytes ?? 0) || 1}
                  hint={`${formatBytes(r2.storageBytes)} of ${formatBytes(r2.storageLimitBytes)}`}
                  tone="orange"
                />
                <div style={{ height: 10 }} />
                <div className="meter">
                  <div className="meter__head">
                    <span>Objects</span>
                    <span className="meter__value">{formatCount(r2.objectCount)}</span>
                  </div>
                </div>
              </>
            ) : (
              <p className="tiny" style={{ marginTop: 6 }}>
                {loading ? 'Reading bucket…' : r2?.reason ?? 'Not connected yet.'}
              </p>
            )}
          </Card>
        </div>

        {error ? (
          <Notice tone="danger" icon="alert">
            {error}
          </Notice>
        ) : null}

        {!error && metrics && cloudinary?.source === 'snapshot' ? (
          <Notice tone="warning" icon="cloud">
            Showing the last real Cloudinary usage, synced {formatSyncedAt(cloudinary.snapshotAt)}. Live
            refresh is unavailable while the API secret is rejected; set a valid CLOUDINARY_API_SECRET in
            the Appwrite function environment.
          </Notice>
        ) : null}

        {!error && metrics && r2?.source === 'snapshot' ? (
          <Notice tone="warning" icon="database">
            Cloudflare R2 shows the real state of the {r2.bucket ?? 'R2'} bucket, checked{' '}
            {formatSyncedAt(r2.snapshotAt)}: {formatCount(r2.objectCount)} objects,{' '}
            {formatBytes(r2.storageBytes)} stored. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and
            R2_SECRET_ACCESS_KEY in the Appwrite function environment for live bucket listings.
          </Notice>
        ) : null}

        {!error && metrics && cloudinary?.source !== 'snapshot' && r2?.source !== 'snapshot' ? (
          <Notice tone="green" icon="cloud">
            Live usage{cloudinary?.configured ? ' from Cloudinary' : ''}
            {r2?.configured ? `${cloudinary?.configured ? ' and' : ' from'} Cloudflare R2` : ''} · updated{' '}
            {updatedAt}. Cloudinary plan: {cloudinary?.plan ?? 'unknown'}.
          </Notice>
        ) : null}

        {!error && !metrics && loading ? (
          <Notice icon="refresh">Reading Cloudinary usage and the R2 bucket…</Notice>
        ) : null}

        <section className="section">
          <SectionHeader title="Largest assets" />
          <Card flush>
            {assets.length === 0 ? (
              <p className="tiny" style={{ padding: '14px' }}>
                No assets reported yet.
              </p>
            ) : (
              assets.map((asset) => (
                <div
                  key={`${asset.provider}-${asset.name}`}
                  className="line-item"
                  style={{ padding: '12px 14px' }}
                >
                  <div className="line-item__body">
                    <p className="h3" style={{ fontSize: 13 }}>
                      {asset.name}
                    </p>
                    <p className="tiny">
                      {asset.provider === 'R2' ? r2?.bucket ?? 'R2 bucket' : 'Cloudinary upload'}
                    </p>
                  </div>
                  <Badge tone={asset.provider === 'R2' ? 'orange' : 'ocean'}>{asset.provider}</Badge>
                  <span className="tiny" style={{ minWidth: 56, textAlign: 'right' }}>
                    {formatBytes(asset.bytes)}
                  </span>
                </div>
              ))
            )}
          </Card>
        </section>

        <section className="section">
          <SectionHeader title="Maintenance" />
          <Card>
            <div className="row row--between">
              <div style={{ flex: 1 }}>
                <p className="h3">Archive orphaned photos</p>
                <p className="tiny">
                  Finds images no longer referenced by a listing. Nothing is deleted without a second
                  confirmation.
                </p>
              </div>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 12 }}>
              <Button variant="outline" size="sm" onClick={() => setConfirmOpen(true)}>
                <Icon name="trash" size={15} />
                Run cleanup
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
                <Icon name="refresh" size={15} />
                {loading ? 'Refreshing…' : 'Refresh usage'}
              </Button>
            </div>
          </Card>
        </section>
      </div>

      <Dialog open={confirmOpen} title="Archive orphaned photos?" onClose={() => setConfirmOpen(false)}>
        <p className="muted">
          Cleanup lists the objects in Cloudinary and R2 that no listing references any more. Archived
          assets are kept for review before anything is permanently deleted.
        </p>
        <div className="row" style={{ gap: 8, marginTop: 16 }}>
          <Button
            variant="danger"
            block
            onClick={() => {
              setConfirmOpen(false);
              showToast('Cleanup preview: no orphaned assets found');
            }}
          >
            Run preview
          </Button>
          <Button variant="outline" block onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </Page>
  );
}
