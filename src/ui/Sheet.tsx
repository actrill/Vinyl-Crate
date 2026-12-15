import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useCallback, useId, type ReactNode } from 'react';
import { useBackHandler } from '../state/hooks';

/** Modal bottom sheet. Closes on backdrop tap and the Android back button. */
export function Sheet({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const id = useId();
  useBackHandler(useCallback(() => { onClose(); return true; }, [onClose]));
  return (
    <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className={`sheet ${className ?? ''}`} role="dialog" aria-modal="true" aria-labelledby={id}
        initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
        <header className="row">
          <h2 id={id} className="grow">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={22} aria-hidden /></button>
        </header>
        {children}
      </motion.div>
    </motion.div>
  );
}
