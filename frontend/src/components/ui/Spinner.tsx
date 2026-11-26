import { Loader } from './Loader'

/** Kept for compatibility: both delegate to the shared <Loader>. */
export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <Loader variant="inline" label={label} />
}

export function FullPageSpinner() {
  return <Loader variant="page" label="Preparing your workspace…" />
}
