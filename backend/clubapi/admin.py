from django.contrib import admin
from .models import (Department, Event, Member, Workshop, Application, Participant, DepartmentPlan, EventChecklist, Activity, WorkspaceVersion)
for model in [Department, Event, Member, Workshop, Application, Participant, DepartmentPlan, EventChecklist, Activity, WorkspaceVersion]:
    admin.site.register(model)
