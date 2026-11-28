import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import type { IconName } from './Icon'

export function Panel({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return <section className="dash-panel">
    <div className="dash-panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>
    {children}
  </section>
}

export function Stats({ stats }: { stats: { label: string; count: number | string; icon: IconName; detail: string }[] }) {
  return <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
    {stats.map(({ label, count, icon, detail }) => <div key={label} className="dash-stat">
      <dt>{label}</dt><dd className="dash-stat-value">{count}</dd>
      <dd className="mt-1 text-xs leading-5 text-[#6b647b]">{detail}</dd>
      <span className="dash-stat-icon"><Icon name={icon} className="size-4" /></span>
    </div>)}
  </dl>
}

export function Badge({ children }: { children: string }) {
  const tone = ['Published', 'Confirmed', 'Accepted', 'Complete', 'Checked in', 'Present', 'Pro'].includes(children) ? 'green'
    : ['Pending', 'Draft', 'Intermediate'].includes(children) ? 'amber'
    : children === 'Declined' ? 'rose' : 'violet'
  return <span className={`dash-badge ${tone}`}>{children}</span>
}

export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  return <div className="flex min-w-[92px] items-center gap-2">
    <progress className="dash-progress" max={total || 1} value={done} aria-label={label} />
    <span className="shrink-0 text-xs font-bold text-[#665b78]">{total ? Math.round(done / total * 100) : 0}%</span>
  </div>
}

export function Empty({ title, body }: { title: string; body: string }) {
  return <div className="dash-empty"><Icon name="list" className="mx-auto size-5 text-[#7324c7]" /><b className="mt-3 block">{title}</b><p className="mt-1 text-sm text-[#6b647b]">{body}</p></div>
}

export function Dialog({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return <dialog ref={ref} className="dash-dialog" aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === e.currentTarget) { const bounds = e.currentTarget.getBoundingClientRect(); if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) onClose() } }}>
    <div className="dash-panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button type="button" onClick={onClose} aria-label="Close dialog" className="dash-icon-button"><Icon name="close" className="size-4" /></button></div>
    <div className="p-5 sm:p-6">{children}</div>
  </dialog>
}

export function FormFooter({ cancel, submit = 'Save changes' }: { cancel: () => void; submit?: string }) {
  return <div className="mt-5 flex justify-end gap-2"><button type="button" className="dash-button" onClick={cancel}>Cancel</button><button type="submit" className="dash-button primary">{submit}</button></div>
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label className="dash-search"><Icon name="search" className="size-4 shrink-0" /><input aria-label={placeholder} placeholder={placeholder} type="search" value={value} onChange={e => onChange(e.target.value)} /></label>
}

export function exportCsv(name: string, rows: string[][]) {
  const csv = rows.map(row => row.map(cell => {
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(cell) ? `'${cell}` : cell
    return `"${safe.replace(/"/g, '""')}"`
  }).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
