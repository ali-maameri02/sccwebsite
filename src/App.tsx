import { useEffect, useLayoutEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { createBrowserRouter, Link, NavLink, Outlet, RouterProvider, useLocation } from 'react-router'
import { listEvents, university } from './club'
import { DepartmentDetails, EventCard, EventDetails, EventDirectory, NotFound, Registration } from './PublicPages'
import { Icon } from './Icon'
import { ClubIdentity } from './ClubIdentity'
import { useWorkspace, WorkspaceProvider } from './workspace'
import { api } from './api'
import type { LegacyEntry } from './LegacyWorkspace'

const legacyTones = ['leader-one', 'leader-two', 'leader-three']

function LegacyPortrait({ entry }: { entry: LegacyEntry }) {
  const [failed, setFailed] = useState(false)
  const initials = entry.name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
  return entry.image && !failed
    ? <img src={entry.image} alt={entry.name} className="absolute inset-0 size-full object-cover" loading="lazy" onError={() => setFailed(true)} />
    : <div className="leader-initials" aria-hidden="true">{initials}</div>
}

function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <Link to="/" className="flex w-fit items-center gap-3" aria-label="Start Coding Club home">
      <img src="/assets/scc-mark.webp" alt="" width="41" height="37" className="w-9 object-contain sm:w-10" />
      <span className="leading-none">
        <span className={`block text-[15px] font-extrabold tracking-[-.02em] ${dark ? 'text-white' : 'text-[#17121e]'}`}>START CODING</span>
        <span className={`mt-1 block text-[8px] font-bold tracking-[.33em] ${dark ? 'text-white/50' : 'text-[color:var(--site-accent)]'}`}>CLUB</span>
      </span>
    </Link>
  )
}

const navigation = [
  { title: 'About', to: '/#about' },
  { title: 'Departments', to: '/#departments' },
  { title: 'Events', to: '/events' },
  { title: 'Legacy', to: '/#legacy' },
]

function Layout() {
  const { data: { site } } = useWorkspace()
  const email = site.email || 'hello@startcoding.club'
  const theme = {
    '--site-accent': site.accent || '#6B0ACB',
    '--site-accent-hover': site.accent ? `color-mix(in srgb, ${site.accent}, black 24%)` : '#510697',
    '--site-heading-gradient': site.accent ? `linear-gradient(95deg, ${site.accent}, var(--site-accent-hover))` : undefined,
    '--site-background': site.background || '#f7f5f8',
  } as CSSProperties
  const location = useLocation()
  const [openLocation, setOpenLocation] = useState<string | null>(null)
  const mobileOpen = openLocation === location.key

  useLayoutEffect(() => {
    const target = location.hash && document.getElementById(location.hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname, location.hash])

  return (
    <div style={theme} className="min-h-screen bg-[var(--site-background)] text-[#17121e]">
      <header className="fixed inset-x-0 top-0 z-40 border-b border-black/7 bg-[var(--site-background)]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-[1400px] items-center justify-between px-5 md:px-8 lg:px-12">
          <Logo />
          <nav className="hidden items-center gap-8 lg:flex" aria-label="Main navigation">
            {navigation.map(item => <Link key={item.title} to={item.to} className="nav-link">{item.title}</Link>)}
          </nav>
          <div className="hidden items-center gap-4 lg:flex">
            <NavLink to="/portal" className="nav-link">Member portal</NavLink>
            <Link to="/join" className="group flex items-center gap-2 rounded-full bg-[#17121e] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--site-accent)]">
              Join SCC <Icon name="arrow" className="size-4 transition group-hover:translate-x-1" />
            </Link>
          </div>
          <button onClick={() => setOpenLocation(mobileOpen ? null : location.key)} className="grid size-11 place-items-center rounded-full border border-black/10 lg:hidden" aria-label="Toggle navigation" aria-expanded={mobileOpen}>
            <Icon name={mobileOpen ? 'close' : 'menu'} />
          </button>
        </div>
        {mobileOpen && (
          <div className="border-t border-black/7 bg-[var(--site-background)] px-5 py-6 lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {[...navigation, { title: 'Member portal', to: '/portal' }].map(item => <Link key={item.title} to={item.to} onClick={() => setOpenLocation(null)} className="rounded-xl px-3 py-3 text-lg font-bold hover:bg-white">{item.title}</Link>)}
              <Link to="/join" onClick={() => setOpenLocation(null)} className="mt-3 rounded-xl bg-[#17121e] px-4 py-3 font-bold text-white">Join SCC</Link>
            </nav>
          </div>
        )}
      </header>

      <main className="pt-[76px]"><Outlet /></main>

      <footer id="contact" style={{ backgroundColor: site.footer_color || undefined }} className="bg-[#0f0b13] px-5 pb-8 pt-20 text-white md:px-8 lg:px-12">
        <div className="mx-auto max-w-[1400px]">
          <div className="grid gap-14 border-b border-white/10 pb-16 lg:grid-cols-[1.5fr_1fr_1fr]">
            <div><Logo dark /><p className="mt-7 max-w-sm text-sm leading-6 text-white/55">{site.footer_description || 'A student-powered technology community creating space to learn, build, and belong.'}</p></div>
            <div><h3 className="footer-title">EXPLORE</h3><div className="mt-5 grid gap-3 text-sm text-white/65">{[...navigation, { title: 'Event archive', to: '/events/archive' }, { title: 'Join SCC', to: '/join' }].map(item => <Link key={item.title} className="w-fit hover:text-white" to={item.to}>{item.title}</Link>)}</div></div>
            <div><h3 className="footer-title">FIND US</h3><div className="mt-5 grid gap-4 text-sm text-white/65"><span className="flex gap-3"><Icon name="map" className="mt-0.5 size-4 shrink-0 text-[#D517DB]" /><span>{site.footer_location || <>{university}<br />Constantine, Algeria</>}</span></span><a className="flex gap-3 hover:text-white" href={`mailto:${email}`}><Icon name="mail" className="size-4" />{email}</a></div></div>
          </div>
          <div className="flex flex-col gap-4 pt-7 text-[10px] font-bold tracking-[.12em] text-white/50 sm:flex-row sm:items-center sm:justify-between"><span>© {new Date().getFullYear()} {site.footer_copyright || 'START CODING CLUB'}</span><span>{site.footer_tagline || 'LEARN · BUILD · SHARE'}</span></div>
        </div>
      </footer>
    </div>
  )
}

function Home() {
  const { data: { departments, events } } = useWorkspace()
  const [leaders, setLeaders] = useState<LegacyEntry[]>([])
  const [leaderIndex, setLeaderIndex] = useState(0)
  useEffect(() => {
    let active = true
    api<{ entries: LegacyEntry[] }>('legacy/').then(result => {
      if (active) setLeaders(result.entries)
    }).catch(() => { /* The heading and introduction remain available. */ })
    return () => { active = false }
  }, [])
  const leader = leaders[leaderIndex]
  const nextLeader = (direction: number) => setLeaderIndex(index => (index + direction + leaders.length) % leaders.length)
  const featured = listEvents(true, events).slice(0, 3)

  return (
    <>
        <ClubIdentity />

        <section id="departments" className="bg-[#17121e] px-5 py-24 text-white md:px-8 md:py-32 lg:px-12">
          <div className="mx-auto max-w-[1400px]">
            <div className="section-heading light">
              <div><span className="eyebrow">02 · OUR DEPARTMENTS</span><h2>Find your field.<br /><span>Make your mark.</span></h2></div>
              <p>Explore IT, Media, and External Relations to find the work you’d like to do at SCC.</p>
            </div>
            <div className="mt-16 grid gap-px overflow-hidden rounded-3xl bg-white/12 lg:grid-cols-3">
              {departments.map((item) => (
                <Link key={item.slug} to={`/departments/${item.slug}`} className="department-card group">
                  <div className={`absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r ${item.color} transition-all duration-500 group-hover:h-full group-hover:opacity-15`} />
                  {item.cover && <img src={item.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-25" />}
                  <div className="relative flex h-full flex-col">
                    <div className="flex items-start justify-between text-[10px] font-extrabold tracking-[.18em] text-white/38"><span>{item.id}</span><span>{item.tag}</span></div>
                    <div className="my-9 grid size-14 place-items-center rounded-2xl border border-white/14 bg-white/5 text-white transition duration-500 group-hover:-translate-y-1 group-hover:rotate-3 group-hover:border-[#D517DB] group-hover:bg-[#D517DB]"><Icon name={item.icon} /></div>
                    <h3 className="text-2xl font-extrabold tracking-[-.04em]">{item.name}{item.slug === 'er' && ' (ER)'}</h3>
                    <p className="mt-3 max-w-sm text-sm leading-6 text-white/65">{item.description}</p>
                    <ul className="mb-7 mt-5 flex flex-wrap gap-2">{item.tracks.map(track => <li key={track.name} className="rounded-full border border-white/16 px-3 py-1 text-xs text-white/75">{track.name}</li>)}</ul>
                    <div className="mt-auto flex items-center gap-2 text-xs font-bold text-white/75 transition group-hover:text-white">Explore department <Icon name="arrow" className="size-4 transition group-hover:translate-x-1" /></div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="events" className="px-5 py-24 md:px-8 md:py-32 lg:px-12">
          <div className="mx-auto max-w-[1400px]">
            <div className="section-heading">
              <div><span className="eyebrow">03 · EVENTS & ACTIVITIES</span><h2>Show up curious.<br /><span>Leave inspired.</span></h2></div>
              <p>Workshops, competitions, talks, and late-night builds designed to make learning feel less like a lecture and more like momentum.</p>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Link to="/events" className="pill-button">Upcoming events <Icon name="arrow" className="size-4" /></Link>
              <Link to="/events/archive" className="pill-button secondary">Event archive</Link>
            </div>
            {featured.length > 0 && <><p className="mt-8 text-sm text-black/60">Sample events and dates</p><div className="mt-3 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{featured.map(item => <EventCard key={item.id} event={item} />)}</div></>}
          </div>
        </section>

        <section id="legacy" className="overflow-hidden bg-[#ebe6ef] px-5 py-24 md:px-8 md:py-32 lg:px-12">
          <div className="mx-auto max-w-[1400px]">
            <span className="eyebrow">04 · OUR LEGACY</span>
            <div className="mt-8 grid items-center gap-14 lg:grid-cols-[.85fr_1.15fr]">
              <div>
                <h2 className="text-[clamp(3.2rem,6vw,6.6rem)] font-black leading-[.88] tracking-[-.07em]">Built by<br /><span className="text-[color:var(--site-accent)]">believers.</span></h2>
                <p className="mt-7 max-w-md text-base leading-7 text-black/55">Honoring the founders and leaders who gave their time, courage, and care to turn a small idea into a lasting community.</p>
                {leaders.length > 1 && <div className="mt-10 flex items-center gap-3">
                  <button onClick={() => nextLeader(-1)} className="carousel-button rotate-180" aria-label="Previous leader"><Icon name="arrow" /></button>
                  <button onClick={() => nextLeader(1)} className="carousel-button" aria-label="Next leader"><Icon name="arrow" /></button>
                  <span className="ml-3 text-xs font-black tracking-[.15em] text-black/35">{String(leaderIndex + 1).padStart(2, '0')} / {String(leaders.length).padStart(2, '0')}</span>
                </div>}
              </div>
              {leader && <div className="relative" aria-live="polite">
                <div className={`leader-portrait ${legacyTones[leaderIndex % legacyTones.length]}`}>
                  <LegacyPortrait key={leaderIndex} entry={leader} />
                  <div className="absolute left-8 top-8 text-[10px] font-bold tracking-[.2em] text-white/55">SCC LEGACY SERIES</div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-8 pt-28 text-white md:p-10">
                    {leader.quote && <p className="max-w-xl text-2xl font-semibold leading-snug tracking-[-.025em] md:text-3xl">“{leader.quote}”</p>}
                    <div className="mt-7"><b className="block text-lg">{leader.name}</b><span className="text-xs font-bold tracking-[.12em] text-white/55">{leader.role.toUpperCase()}</span></div>
                  </div>
                </div>
              </div>}
            </div>
          </div>
        </section>
    </>
  )
}

const router = createBrowserRouter([
  { path: '/portal/:role?/:section?', HydrateFallback: () => <p role="status" className="page-container py-14 text-sm font-bold text-[#5b209c]">Loading member workspace…</p>, lazy: async () => ({ Component: (await import('./Portal')).Portal }) },
  {
    Component: Layout,
    children: [
      { index: true, Component: Home },
      { path: 'departments/:slug', Component: DepartmentDetails },
      { path: 'events', element: <EventDirectory key="upcoming" /> },
      { path: 'events/archive', element: <EventDirectory key="archive" archive /> },
      { path: 'events/:id', Component: EventDetails },
      { path: 'join', Component: Registration },
      { path: 'events/:id/register', element: <Registration eventRegistration /> },
      { path: '*', Component: NotFound },
    ],
  },
])

export default function App() {
  return <WorkspaceProvider><RouterProvider router={router} /></WorkspaceProvider>
}
