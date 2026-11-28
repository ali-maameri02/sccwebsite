from django.db import migrations, models


def records(name):
    return migrations.CreateModel(
        name=name,
        fields=[('key', models.CharField(max_length=128, primary_key=True, serialize=False)),
                ('data', models.JSONField(default=dict))],
    )

class Migration(migrations.Migration):
    initial = True
    dependencies = []
    operations = [
        records(name) for name in ['Department', 'Event', 'Member', 'Workshop', 'Application', 'Participant', 'DepartmentPlan', 'EventChecklist']
    ] + [
        migrations.CreateModel(name='WorkspaceVersion', fields=[('id', models.PositiveSmallIntegerField(default=1, primary_key=True, serialize=False)), ('revision', models.PositiveBigIntegerField(default=1))]),
        migrations.CreateModel(name='Activity', fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')), ('message', models.CharField(max_length=500)), ('timestamp', models.DateTimeField(auto_now_add=True))], options={'ordering': ['-timestamp']}),
    ]
