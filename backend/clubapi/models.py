import uuid

from django.db import models

class WorkspaceVersion(models.Model):
    """Single row coordinates updates across the typed collections."""
    id = models.PositiveSmallIntegerField(primary_key=True, default=1)
    revision = models.PositiveBigIntegerField(default=1)

class JsonRecord(models.Model):
    key = models.CharField(max_length=128, primary_key=True)
    data = models.JSONField(default=dict)
    class Meta:
        abstract = True
    def __str__(self):
        return self.key

class Department(JsonRecord):
    pass

class Event(JsonRecord):
    pass

class Member(JsonRecord):
    pass

class Workshop(JsonRecord):
    pass

class Application(JsonRecord):
    pass

class Participant(JsonRecord):
    pass

class DepartmentPlan(JsonRecord):
    pass

class EventChecklist(JsonRecord):
    pass

class Activity(models.Model):
    message = models.CharField(max_length=500)
    timestamp = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ['-timestamp']


class PortalAccess(models.Model):
    class Role(models.TextChoices):
        LEADERSHIP = 'leadership', 'President / Vice President'
        LEADER = 'leader', 'Department leader'
        OWNER = 'project-owner', 'Event project owner'

    user = models.OneToOneField('auth.User', on_delete=models.CASCADE)
    role = models.CharField(max_length=20, choices=Role.choices)
    scope = models.CharField(max_length=128, blank=True)


class SiteSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    email = models.EmailField(blank=True)
    accent = models.CharField(max_length=7, blank=True)
    background = models.CharField(max_length=7, blank=True)
    footer_color = models.CharField(max_length=7, blank=True)
    footer_description = models.CharField(max_length=300, blank=True)
    footer_location = models.CharField(max_length=150, blank=True)
    footer_tagline = models.CharField(max_length=100, blank=True)
    footer_copyright = models.CharField(max_length=100, blank=True)
    about_title = models.CharField(max_length=100, blank=True)
    about_highlight = models.CharField(max_length=50, blank=True)
    about_intro = models.CharField(max_length=300, blank=True)
    about_who = models.TextField(max_length=600, blank=True)
    about_mission = models.TextField(max_length=600, blank=True)
    about_join = models.TextField(max_length=600, blank=True)
    about_activity_title = models.CharField(max_length=150, blank=True)
    about_activities = models.TextField(max_length=600, blank=True)


class LegacySettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    entries = models.JSONField(default=list)


class DepartmentCover(models.Model):
    department = models.OneToOneField(Department, on_delete=models.CASCADE, primary_key=True)
    content_type = models.CharField(max_length=32)
    image = models.BinaryField()


def default_partner_logos():
    return [
        {'name': name, 'logo': ''}
        for name in ('Ministry of Higher Education', 'Université Constantine 2',
                     'Faculty of NTIC', 'DASCS', 'Start Coding Club')
    ]


class AiPreneurEvent(models.Model):
    slug = models.SlugField(primary_key=True)
    name = models.CharField(max_length=120)
    venue = models.CharField(max_length=200)
    starts_on = models.DateField()
    ends_on = models.DateField()
    registration_open = models.BooleanField(default=True)
    registration_deadline = models.DateField()
    capacity = models.PositiveIntegerField(default=0, help_text='Zero means unlimited.')
    max_clubs = models.PositiveIntegerField(default=20)
    members_per_club = models.PositiveIntegerField(default=3)
    hackathon_per_club = models.PositiveIntegerField(default=2)
    hackathon_cover = models.TextField(blank=True)
    partner_logos = models.JSONField(default=default_partner_logos, blank=True)
    guest_clubs = models.JSONField(default=list, blank=True)
    participating_clubs = models.JSONField(default=list, blank=True)
    revision = models.PositiveIntegerField(default=0, editable=False)

    class Meta:
        permissions = [('manage_ai_preneur', 'Can manage AI-PRENEUR')]


class AiPreneurRegistration(models.Model):
    event = models.ForeignKey(AiPreneurEvent, on_delete=models.PROTECT, related_name='registrations')
    code = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=30, blank=True)
    organization = models.CharField(max_length=160)
    profile = models.CharField(max_length=40)
    club = models.CharField(max_length=120, blank=True)
    club_key = models.CharField(max_length=300, blank=True, editable=False)
    student_id = models.CharField(max_length=80, blank=True)
    activities = models.JSONField(default=list)
    consent = models.BooleanField(default=False)
    source = models.CharField(max_length=12, default='online')
    status = models.CharField(max_length=12, choices=[('confirmed', 'Confirmed'), ('cancelled', 'Cancelled')], default='confirmed')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['event', 'email'], name='aip_unique_event_email')]


class AiPreneurCheckIn(models.Model):
    registration = models.ForeignKey(AiPreneurRegistration, on_delete=models.PROTECT, related_name='checkins')
    day = models.DateField()
    checked_at = models.DateTimeField(auto_now_add=True)
    operator = models.ForeignKey('auth.User', null=True, on_delete=models.SET_NULL)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['registration', 'day'], name='aip_unique_registration_day')]


class AiPreneurSpeaker(models.Model):
    event = models.ForeignKey(AiPreneurEvent, on_delete=models.CASCADE, related_name='speakers')
    name = models.CharField(max_length=120)
    initials = models.CharField(max_length=8)
    photo = models.TextField(blank=True)
    linkedin = models.URLField(max_length=2048, blank=True)
    instagram = models.URLField(max_length=2048, blank=True)
    facebook = models.URLField(max_length=2048, blank=True)
    github = models.URLField(max_length=2048, blank=True)
    x = models.URLField(max_length=2048, blank=True)
    website = models.URLField(max_length=2048, blank=True)
    role = models.CharField(max_length=120)
    org = models.CharField(max_length=120)
    kind = models.CharField(max_length=80)
    bio = models.TextField(max_length=1500)
    session = models.CharField(max_length=180)
    time = models.CharField(max_length=60)
    position = models.PositiveSmallIntegerField(default=0)
    published = models.BooleanField(default=True)

    class Meta:
        ordering = ['position', 'pk']


class AiPreneurProgramItem(models.Model):
    event = models.ForeignKey(AiPreneurEvent, on_delete=models.CASCADE, related_name='program')
    day = models.DateField()
    time = models.TimeField()
    end = models.CharField(max_length=12)
    type = models.CharField(max_length=30)
    title = models.CharField(max_length=180)
    desc = models.TextField(max_length=1500)
    speaker = models.CharField(max_length=180, blank=True)
    speakers = models.ManyToManyField(AiPreneurSpeaker, blank=True, related_name='program_items')
    room = models.CharField(max_length=180)
    published = models.BooleanField(default=True)

    class Meta:
        ordering = ['day', 'time', 'pk']
