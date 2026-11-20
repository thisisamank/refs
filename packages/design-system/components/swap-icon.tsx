/**
 * Two icons in one slot that cross-fade when `active` changes, such as copy to check or pending to done. Both stay
 * mounted, so the leaving icon animates out while the arriving one animates in.
 */
export function SwapIcon({ active, on, off, className = "" }: { active: boolean; on: React.ReactNode; off: React.ReactNode; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center ${className}`}>
      <span className="swap-icon col-start-1 row-start-1" data-hidden={active ? undefined : ""}>
        {on}
      </span>
      <span className="swap-icon col-start-1 row-start-1" data-hidden={active ? "" : undefined}>
        {off}
      </span>
    </span>
  );
}
