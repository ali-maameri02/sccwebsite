import { Link } from 'react-router'
import { university } from './club'
import { useWorkspace } from './workspace'
import { Icon } from './Icon'

const pillars = [
  { icon: 'people', title: 'Who we are', text: `Start Coding Club (SCC) is a university club at ${university}. We bring together students who are curious about coding and technology.` },
  { icon: 'target', title: 'Our mission', text: 'Help students build coding skills, foster innovation, and grow an active technology community at our university.' },
  { icon: 'spark', title: 'Why join?', text: 'Practice coding, work on projects with a team, and meet peers who can help you learn. No experience is needed to get started.' },
] as const

export function ClubIdentity() {
  const { data: { site } } = useWorkspace()
  const descriptions = [site.about_who, site.about_mission, site.about_join]
  const activities = site.about_activities.split('\n').map(item => item.trim()).filter(Boolean)
  return (
    <>
      <section id="home" className="identity-hero overflow-hidden">
        <div className="mx-auto grid max-w-[1400px] items-center gap-10 px-5 py-14 sm:py-19 md:px-8 lg:min-h-[590px] lg:grid-cols-[1.05fr_.95fr] lg:px-12">
          <div className="min-w-0">
            <p className="mb-6 flex items-center gap-3 text-xs font-extrabold tracking-[.19em] text-[#5b209c]"><span className="h-px w-8 bg-[#891fd2]" /> CODE · LEARN · GROW</p>
            <h1 className="text-[clamp(3.5rem,7.6vw,7.5rem)] font-extrabold leading-[.92] tracking-[-.08em] text-[#130c38]">Start <span className="identity-accent">Coding</span><br />Club<span className="text-[#7322cc]">.</span></h1>
            <p className="mt-7 max-w-md text-base leading-7 text-[#42385f] md:text-lg">{site.about_intro || 'A student community for learning to code, building projects, and sharing what we learn.'}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/join" className="pill-button">Join the club <Icon name="arrow" className="size-4" /></Link>
              <Link to="/events" className="pill-button secondary"><Icon name="calendar" className="size-4 text-[color:var(--site-accent)]" /> Upcoming events</Link>
            </div>
            <p className="mt-8 flex items-start gap-2.5 text-sm font-bold text-[#4e3971]"><Icon name="map" className="size-4 shrink-0 text-[color:var(--site-accent)]" />{university}</p>
          </div>
          <div className="identity-art relative mx-auto grid aspect-[1.18] w-full max-w-[550px] place-items-center overflow-hidden rounded-[2rem] border border-[#c8b6ec]/65">
            <div className="cover-orbit" aria-hidden="true" />
            <img className="relative w-[64%] max-w-[340px] drop-shadow-[0_15px_30px_rgba(92,15,190,.24)]" src="/assets/scc-mark.webp" alt="Official Start Coding Club logo" width="1081" height="981" fetchPriority="high" />
            <span className="absolute bottom-4 left-5 text-[9px] font-extrabold tracking-[.2em] text-[#412071] sm:bottom-6 sm:left-7">CONSTANTINE, ALGERIA</span>
            <span className="absolute bottom-4 right-5 text-[9px] font-extrabold tracking-[.2em] text-[#412071] sm:bottom-6 sm:right-7" aria-hidden="true">SCC / 01</span>
          </div>
        </div>
        <div className="border-y border-[#ddd1ee] bg-white/60">
          <ul className="mx-auto grid max-w-[1400px] grid-cols-3 divide-x divide-[#ddd1ee] px-5 md:px-8 lg:px-12">
            {([{ icon: 'code', label: 'Coding' }, { icon: 'spark', label: 'Innovation' }, { icon: 'people', label: 'Community' }] as const).map(item => <li className="flex flex-col items-center justify-center gap-2 py-4 text-xs font-extrabold text-[#36225c] sm:flex-row sm:gap-3 sm:py-5 sm:text-sm" key={item.label}><Icon name={item.icon} className="size-4 text-[color:var(--site-accent)]" />{item.label}</li>)}
          </ul>
        </div>
      </section>
      <section id="about" className="px-5 py-20 md:px-8 md:py-26 lg:px-12">
        <div className="mx-auto max-w-[1400px]">
          <span className="eyebrow">01 · ABOUT SCC</span>
          <h2 className="mt-4 text-[clamp(3rem,6vw,6rem)] font-extrabold leading-[.97] tracking-[-.065em] text-[#130c38]">{site.about_title || 'Learn. Build.'} <span className="identity-accent">{site.about_highlight || 'Share.'}</span></h2>
          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {pillars.map((item, index) => <article key={item.title} className="about-card group">
              <div className="flex justify-between"><span className="icon-tile"><Icon name={item.icon} /></span><span className="eyebrow">0{index + 1}</span></div>
              <h3 className="!mt-7">{item.title}</h3><p>{descriptions[index] || item.text}</p>
            </article>)}
          </div>
          <div className="mt-5 grid overflow-hidden rounded-3xl border border-[#dbd0ee] bg-[#f0e9fc] lg:grid-cols-2">
            <div className="p-7 sm:p-10 lg:p-12">
              <span className="eyebrow">WHAT WE DO</span>
              <h3 className="mt-3 text-3xl font-extrabold tracking-tight text-[#130c38] sm:text-4xl">{site.about_activity_title || 'Put what you learn into practice.'}</h3>
              <ul className="mt-6 space-y-3">
                {(activities.length ? activities : ['Coding workshops and team projects', 'Tech events and meetups', 'Learning resources and peer support', 'Hackathons and challenges']).map(item => <li className="flex items-center gap-3 text-sm font-bold text-[#3e2e59]" key={item}><Icon name="check" className="size-4 text-[color:var(--site-accent)]" />{item}</li>)}
              </ul>
              <Link to="/join" className="pill-button mt-7">Join SCC <Icon name="arrow" className="size-4" /></Link>
            </div>
            <figure className="relative min-h-64 overflow-hidden lg:min-h-full">
              <img className="absolute inset-0 size-full object-cover" src="/assets/scc-workshop.webp" loading="lazy" alt="Illustration of students collaborating on a laptop during a workshop" width="1000" height="750" />
              <figcaption className="absolute bottom-3 right-3 rounded-full bg-[#130c38]/80 px-3 py-1.5 text-[10px] font-bold text-white">Illustrative image</figcaption>
            </figure>
          </div>
        </div>
      </section>
    </>
  )
}
