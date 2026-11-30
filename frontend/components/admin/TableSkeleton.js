'use client';

import styles from '@/app/admin/admin.module.css';

export function TableSkeleton({ rows = 6, cols = 5, compact = false }) {
  return (
    <div
      className={styles.skeletonTableWrap}
      role="status"
      aria-live="polite"
      aria-label="Loading records"
    >
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={rIdx}
          className={`${styles.skeletonRow} ${compact ? styles.skeletonRowCompact : ''}`}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((__, cIdx) => (
            <span
              key={cIdx}
              className={styles.skeletonBar}
              style={{
                width: cIdx === 0 ? '82%' : cIdx === cols - 1 ? '60%' : '74%'
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function KpiSkeletonGrid({ count = 4 }) {
  return (
    <div className={styles.kpiGrid} role="status" aria-label="Loading metrics">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={styles.kpiCard}>
          <span className={styles.skeletonBar} style={{ width: '52%', height: '12px' }} />
          <span className={styles.skeletonBar} style={{ width: '68%', height: '24px', marginTop: '10px' }} />
          <span className={styles.skeletonBar} style={{ width: '44%', height: '11px', marginTop: '8px' }} />
        </div>
      ))}
    </div>
  );
}
