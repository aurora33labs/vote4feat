import { useEffect, useState } from 'react';
import type { ToastType } from '../lib/toast';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

let nextId = 1;

export default function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    function onToast(e: Event) {
      const detail = (e as CustomEvent<{ message: string; type: ToastType }>).detail;
      const id = nextId++;
      setItems((prev) => [...prev, { id, message: detail.message, type: detail.type }]);
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 3500);
    }
    window.addEventListener('app:toast', onToast);
    return () => window.removeEventListener('app:toast', onToast);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {items.map((item) => (
        <div
          key={item.id}
          className={`rounded-md border px-4 py-2 text-sm font-medium ${
            item.type === 'error'
              ? 'border-destructive bg-destructive text-destructive-foreground'
              : 'border-border bg-card text-card-foreground'
          }`}
        >
          {item.message}
        </div>
      ))}
    </div>
  );
}
