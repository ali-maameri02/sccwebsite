"""Portal identity and collection permissions."""
from .models import PortalAccess


def portal_identity(user):
    if not user.is_authenticated or not user.is_active:
        return {'authenticated': False}
    if user.is_superuser:
        return {'authenticated': True, 'role': 'leadership', 'superuser': True, 'username': user.get_username()}
    access = PortalAccess.objects.filter(user=user).first()
    if access is None:
        return {'authenticated': False}
    return {
        'authenticated': True, 'role': access.role, 'scope': access.scope,
        'superuser': False, 'username': user.get_username(),
    }


SCOPED_COLLECTIONS = {
    'leader': {
        'members': 'data__department', 'workshops': 'data__department',
        'applications': 'data__department', 'plans': 'key',
    },
    'project-owner': {'events': 'key', 'participants': 'data__event', 'tasks': 'key'},
}


def scoped_rows(queryset, field, scope):
    return queryset.filter(**{field: scope})
