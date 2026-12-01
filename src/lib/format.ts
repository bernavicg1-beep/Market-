export const formatPeso = (value: number): string =>
  `₱${value.toLocaleString('en-PH', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;

export const formatDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const initials = (name: string): string =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

export const statusLabel: Record<string, string> = {
  pending_payment: 'To pay',
  paid: 'Paid',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready for pickup',
  shipped: 'On the way',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const statusTone: Record<
  string,
  'green' | 'ocean' | 'orange' | 'navy' | 'grey' | 'danger'
> = {
  pending_payment: 'orange',
  paid: 'ocean',
  preparing: 'ocean',
  ready_for_pickup: 'orange',
  shipped: 'navy',
  completed: 'green',
  cancelled: 'danger',
};
