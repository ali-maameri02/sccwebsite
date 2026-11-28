import json
from datetime import date, timedelta
from pathlib import Path

from django.db import migrations


def seed(apps, schema_editor):
    alias = schema_editor.connection.alias
    event_model = apps.get_model('clubapi', 'AiPreneurEvent')
    first_day = date(2026, 12, 13)
    event, created = event_model.objects.using(alias).get_or_create(
        slug='ai-preneur',
        defaults={
            'name': 'AI-PRENEUR', 'venue': 'Université Constantine 2 — Abdelhamid Mehri',
            'starts_on': first_day, 'ends_on': date(2026, 12, 16), 'registration_deadline': date(2026, 12, 3),
        },
    )
    if not created:
        return
    data = json.loads(Path(__file__).with_name('ai_preneur_seed.json').read_text())
    for index, day in enumerate(data['schedules']):
        for item in day:
            apps.get_model('clubapi', 'AiPreneurProgramItem').objects.using(alias).create(
                event=event, day=first_day + timedelta(days=index), **item,
            )
    for position, speaker in enumerate(data['speakers']):
        apps.get_model('clubapi', 'AiPreneurSpeaker').objects.using(alias).create(
            event=event, position=position, **speaker,
        )


class Migration(migrations.Migration):
    dependencies = [('clubapi', '0005_aipreneurevent_aipreneurprogramitem_and_more')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
