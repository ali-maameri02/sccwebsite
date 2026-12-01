import { useId } from 'react'
import { formatDay, type ProgramItem } from '../event'
import { usePreferences } from '../preferences'
import { programEndKind } from './programSchedule'
import { Icon } from './Icon'
import './hackathon-section.css'

type HackathonProps = {
  challenge?: ProgramItem
  cover?: string
  canRegister: boolean
  onRegister: () => void
  onDetails: () => void
}

/** Conceptual finance geometry, not a chart of event or financial results. */
function FinTechComposition() {
  return <svg className="hackathon-feature-art" viewBox="0 0 560 300" width="560" height="300" fill="none" aria-hidden="true" focusable="false">
    <path className="hackathon-art-orbit" d="M28 242C122 282 340 285 464 196C512 162 528 104 512 64L519 59C543 111 518 174 474 205C346 297 126 292 28 249Z" />
    <path className="hackathon-art-guide" d="M36 229C126 263 335 263 453 181M70 176H96L116 156H146M364 60H324L302 82H260M492 226H516V186" />
    <g className="hackathon-art-line">
      <path className="hackathon-art-shadow" d="M64 217L153 190L249 221L162 252Z" />
      <path className="hackathon-art-side" d="M76 192L159 168L235 194V208L152 234L76 207Z" />
      <path className="hackathon-art-surface" d="M76 192L159 168L235 194L152 220Z" />
      <path className="hackathon-art-plane" d="M88 183L159 162L222 184L151 206Z" />
      <path className="hackathon-art-surface" d="M96 129L162 110L217 129V140L150 161L96 142Z" />
      <path className="hackathon-art-accent" d="M92 126L160 75L222 111L153 147Z" />
      <path className="hackathon-art-edge" d="M104 123L160 88L207 111L153 134Z" />
      <path className="hackathon-art-column" d="M108 145L119 148V188L108 184ZM140 155L151 159V199L140 195ZM174 150L184 147V188L174 191ZM202 141L212 138V179L202 182Z" />
      <path className="hackathon-art-edge" d="M114 149V183M146 160V193M179 153V184M207 146V176" />

      <path className="hackathon-art-shadow" d="M226 234L398 202L470 222L294 263Z" />
      <path className="hackathon-art-side" d="M226 125L417 94L451 216L261 251Z" />
      <path className="hackathon-art-surface" d="M218 116L408 85L442 206L252 241Z" />
      <path className="hackathon-art-accent" d="M218 116L408 85L416 114L227 145Z" />
      <path className="hackathon-art-detail" d="M238 127L299 117M373 105L391 102" />
      <path className="hackathon-art-plane" d="M242 157L278 151L286 178L250 185Z" />
      <path className="hackathon-art-detail" d="M260 154L268 181M245 166L282 160M248 176L285 170" />
      <path className="hackathon-art-trace" d="M310 179L331 165L350 169L371 143L395 146M388 140L395 146L390 152" />
      <path className="hackathon-art-ink" d="M258 210L300 202M309 200L333 196M362 191L416 181" />
      <path className="hackathon-art-trace" d="M395 124C401 128 404 134 403 140M402 119C412 125 417 134 414 144" />

      <path className="hackathon-art-guide" d="M386 80L378 54L410 46M470 140L479 165L458 172" />
      <path className="hackathon-art-side" d="M402 45L470 61L461 132L393 116Z" />
      <path className="hackathon-art-plane" d="M396 38L464 54L455 125L387 109Z" />
      <path className="hackathon-art-ink" d="M409 55L448 64L443 108L402 98Z" />
      <path className="hackathon-art-trace" d="M412 42L410 54M428 46L426 59M445 50L442 63M402 99L398 112M420 103L417 116M438 107L435 120M392 62L406 65M390 80L403 83M449 76L461 79M447 94L458 97" />

      <path className="hackathon-art-shadow" d="M454 261C454 252 515 252 515 261C515 270 454 271 454 261Z" />
      <path className="hackathon-art-accent" d="M460 220V248C460 260 509 260 509 248V220Z" />
      <ellipse className="hackathon-art-plane" cx="484.5" cy="220" rx="24.5" ry="8" />
      <path className="hackathon-art-edge" d="M460 230C460 242 509 242 509 230M460 239C460 251 509 251 509 239" />
      <ellipse className="hackathon-art-trace" cx="484.5" cy="220" rx="14" ry="4" />
    </g>
    <text className="hackathon-art-ai" x="425" y="89" textAnchor="middle" direction="ltr">AI</text>
    <g className="hackathon-art-nodes"><circle cx="70" cy="176" r="2.5" /><circle cx="364" cy="60" r="2.5" /><circle cx="492" cy="226" r="2.5" /></g>
  </svg>
}

export function HackathonSection({ challenge, cover, canRegister, onRegister, onDetails }: HackathonProps) {
  const { t, language } = usePreferences()
  const titleId = useId()
  const endKind = programEndKind(challenge?.end ?? '')
  return <section className="hackathon-feature" id="hackathon" aria-labelledby={titleId}>
    <div className="hackathon-feature-shell">
      <div className="hackathon-feature-copy">
        <p className="hackathon-feature-kicker">{t('THE 48-HOUR BUILD')}</p>
        <p className="hackathon-feature-duration" dir="ltr"><span>48</span><span>H</span></p>
        <h2 id={titleId}>{t('BankTech AI & Deep Tech Hackathon')}</h2>
        <p className="hackathon-feature-description">{t('Two builders per club. One high-stakes challenge. Forty-eight hours to turn a real banking problem into a working, defensible prototype.')}</p>
        <div className="hackathon-feature-actions">
          <button className="hackathon-feature-enter" disabled={!canRegister} onClick={onRegister}>{t('Enter the arena')}<Icon name="arrow" /></button>
          <button className="hackathon-feature-details" disabled={!challenge} onClick={onDetails} aria-haspopup="dialog">{t('Challenge details')}<Icon name="arrow" size={18} /></button>
        </div>
      </div>
      <div className="hackathon-feature-context">
        <FinTechComposition />
        <dl className="hackathon-feature-facts">
          <div><dt>{t('TEAM FORMAT')}</dt><dd>{t('02 builders / club')}</dd></div>
          <div><dt>{t('VENUE')}</dt><dd>{challenge?.room?.trim() || t('NTIC Library Hall')}</dd></div>
          <div><dt>{t('REQUIRED')}</dt><dd>{t('Laptop + student ID')}</dd></div>
          <div><dt>{t('Hackathon schedule')}</dt><dd>
            {challenge?.day ? <>
              <span>{formatDay(challenge.day, language)}</span>
              {(challenge.time || challenge.end) && <span className="hackathon-feature-time">
                {challenge.time && <bdi>{challenge.time}</bdi>}
                {challenge.end && <>{challenge.time && (endKind === 'end' ? ' — ' : ' · ')}{endKind !== 'end' && `${t(endKind === 'duration' ? 'Duration' : 'End time / duration')}: `}<bdi>{challenge.end}</bdi></>}
              </span>}
            </> : '—'}
          </dd></div>
        </dl>
        {cover && <figure className="hackathon-feature-cover"><img src={cover} alt={t('Hackathon cover')} loading="lazy" decoding="async" /></figure>}
      </div>
    </div>
  </section>
}
