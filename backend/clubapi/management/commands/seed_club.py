import json
from pathlib import Path
from django.core.management.base import BaseCommand
from django.db import transaction
from clubapi.models import Department, Event, DepartmentPlan, EventChecklist, Member, Workshop, Application, Participant, Activity, WorkspaceVersion

class Command(BaseCommand):
    help = 'Load the original club sample content once; never overwrite existing records.'
    @transaction.atomic
    def handle(self, *args, **options):
        payload = json.loads((Path(__file__).resolve().parents[2] / 'seed_data.json').read_text())
        for model, name, key_field in [(Department, 'departments', 'slug'), (Event, 'events', 'id')]:
            for item in payload[name]:
                model.objects.get_or_create(key=item[key_field], defaults={'data': item})
        WorkspaceVersion.objects.get_or_create(id=1)
        self.stdout.write(self.style.SUCCESS('Original club departments/events seeded (existing data preserved).'))
