import type { FieldErrors } from './api'

export const activities = ['Full Event Pass', 'Conference & Exhibition', 'Expert Workshops', 'BankTech AI & Deep Tech Hackathon']
export const profiles = ['Student visitor', 'Club delegate', 'Hackathon participant', 'Speaker / guest']
export const hackathon = activities[3]
export const registrationLabels: Record<string, string> = {
  name: 'Full name', email: 'Email address', phone: 'Phone number', organization: 'University / Organization',
  profile: 'Participation profile', club: 'Computer science club', student_id: 'National student ID', activities: 'Choose activities', consent: 'Consent',
}
export const registrationLimits: Record<string, number> = { name: 120, email: 254, phone: 30, organization: 160, club: 120, student_id: 80 }

export function validateRegistration(values: Record<string, string>, selected: string[], emailInvalid = false): FieldErrors {
  const errors: FieldErrors = {}
  for (const field of ['name', 'email', 'phone', 'organization', 'profile']) {
    if (!values[field]?.trim()) errors[field] = ['This field is required.']
  }
  for (const [field, limit] of Object.entries(registrationLimits)) {
    if ((values[field]?.trim().length ?? 0) > limit) errors[field] = ['This value is too long.']
  }
  if (values.email?.trim() && emailInvalid) errors.email = ['Enter a valid email address.']
  if (values.phone?.trim()) {
    const phone = values.phone.trim()
    const digits = phone.replace(/\D/g, '')
    if (!/^\+?[0-9 ().-]+$/.test(phone) || digits.length < 7 || digits.length > 15) errors.phone = ['Enter a valid phone number.']
  }
  if (!profiles.includes(values.profile)) errors.profile = ['Select a valid participation profile.']
  if (!selected.length) errors.activities = ['Choose at least one activity.']
  else if (selected.some(value => !activities.includes(value)) || new Set(selected).size !== selected.length) errors.activities = ['Choose each activity once.']
  if ((selected.includes(hackathon) || [profiles[1], profiles[2]].includes(values.profile)) && !values.club?.trim()) errors.club = ['Enter the name of your computer science club.']
  if (values.profile === profiles[2] && !selected.includes(hackathon)) errors.activities = ['Select the Hackathon activity for this participation profile.']
  if (values.consent !== 'on') errors.consent = ['Accept the participant terms to continue.']
  return errors
}

export function registrationErrorText(message: string) {
  if (message === 'This field may not be blank.' || message === 'This field is required.') return 'This field is required.'
  if (/^Ensure this field has no more than \d+ characters\.$/.test(message)) return 'This value is too long.'
  return message
}

// Shared across registration mounts in one App session, so exiting cannot clear an uncertain outcome.
export class RegistrationAttempt {
  state: 'idle' | 'pending' | 'uncertain' = 'idle'
  begin() {
    if (this.state !== 'idle') return false
    this.state = 'pending'
    return true
  }
  finish(uncertain = false) { this.state = uncertain ? 'uncertain' : 'idle' }
}

export type RegistrationStep = 0 | 1 | 2
export type RegistrationDetails = { name: string; email: string; phone: string; organization: string; club: string; student_id: string }
export const registrationSteps = ['Participation', 'Personal details', 'Review and confirm']

export function registrationStepForField(field: string): RegistrationStep {
  if (field === 'profile' || field === 'activities') return 0
  if (['name', 'email', 'phone', 'organization', 'club', 'student_id'].includes(field)) return 1
  return 2
}

export function registrationErrorsForStep(errors: FieldErrors, step: RegistrationStep): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([field]) => registrationStepForField(field) === step))
}

export function firstRegistrationErrorStep(errors: FieldErrors): RegistrationStep {
  return Math.min(2, ...Object.keys(errors).map(registrationStepForField)) as RegistrationStep
}
