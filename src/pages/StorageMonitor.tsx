import { useState } from 'react';
import { AppHeader, Page } from '../components/AppShell';
import { Badge, Button, Card, Dialog, Meter, Notice, SectionHeader } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';

const GB = 1024 * 1024 * 1024;

const ASSETS = [
  { name: 'lanzones.jpg', source: 'Cloudinary', size: '248 KB', usedBy: 'Sweet Camiguin Lanzones' },
  { name: 'pastel.jpg', source: 'Cloudinary', size: '196 KB', usedBy: 'Nene’s Special Pastel' },
  { name: 'tote.jpg', source: 'R2', size: '1.4 MB', usedBy: 'Woven Abaca Tote Bag' },
  { name: 'tablea.jpg', source: 'R2', size: '1.2 MB', usedBy: 'Pure Camiguin Tablea' },
  { name: 'tuna.jpg', source: 'Cloudinary', size: '312 KB', usedBy: 'Fresh Yellowfin Tuna' },
];

export function StorageMonitor() {
  const { user, showToast } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!user || user.role !== 'admin') {
    return (
      <Page header={<AppHeader title="Storage monitor" back />}>
        <Notice tone="warning" icon="lock">
          Admin access is required to view storage quotas and run cleanup.
        </Notice>
      </Page>
    );
  }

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
            <Meter
              label="Storage"
              value={1.2 * GB}
              max={25 * GB}
              hint="1.2 GB of 25 GB"
              tone="ocean"
            />
            <div style={{ height: 10 }} />
            <Meter
              label="Transformations"
              value={8400}
              max={25000}
              hint="8,400 of 25,000"
              tone="green"
            />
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
            <Meter
              label="Storage"
              value={4.8 * GB}
              max={10 * GB}
              hint="4.8 GB of 10 GB"
              tone="orange"
            />
            <div style={{ height: 10 }} />
            <Meter
              label="Class A operations"
              value={12400}
              max={1000000}
              hint="12,400 this month"
              tone="ocean"
            />
          </Card>
        </div>

        <Notice icon="cloud">
          Quotas are demo values. Part 13 reads the real Cloudinary usage API and R2 bucket metrics with
          server-only keys.
        </Notice>

        <section className="section">
          <SectionHeader title="Largest assets" />
          <Card flush>
            {ASSETS.map((asset) => (
              <div key={asset.name} className="line-item" style={{ padding: '12px 14px' }}>
                <div className="line-item__body">
                  <p className="h3" style={{ fontSize: 13 }}>
                    {asset.name}
                  </p>
                  <p className="tiny">{asset.usedBy}</p>
                </div>
                <Badge tone={asset.source === 'R2' ? 'orange' : 'ocean'}>{asset.source}</Badge>
                <span className="tiny" style={{ minWidth: 56, textAlign: 'right' }}>
                  {asset.size}
                </span>
              </div>
            ))}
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
              <Button
                variant="ghost"
                size="sm"
                onClick={() => showToast('Cloudinary and R2 sync arrives in Part 13')}
              >
                <Icon name="refresh" size={15} />
                Refresh usage
              </Button>
            </div>
          </Card>
        </section>
      </div>

      <Dialog open={confirmOpen} title="Archive orphaned photos?" onClose={() => setConfirmOpen(false)}>
        <p className="muted">
          This demo will report how many assets would be archived. Real Cloudinary deletes and R2 object
          cleanup are implemented in Part 13 with a reversible archive step first.
        </p>
        <div className="row" style={{ gap: 8, marginTop: 16 }}>
          <Button
            variant="danger"
            block
            onClick={() => {
              setConfirmOpen(false);
              showToast('Cleanup preview: 0 assets would be archived');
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
