from django.urls import include, path
from . import views
urlpatterns = [
    path('ai-preneur/', include('clubapi.ai_preneur_urls')),
    path('workspace/', views.workspace),
    path('departments/<slug:slug>/cover/', views.department_cover, name='department-cover'),
    path('site-settings/', views.site_settings),
    path('legacy/', views.legacy_settings),
    path('auth/accounts/', views.portal_accounts),
    path('applications/', views.submit_application),
    path('registrations/', views.submit_registration),
    path('csrf/', views.csrf),
    path('auth/session/', views.session),
    path('auth/login/', views.login_view),
    path('auth/logout/', views.logout_view),
    path('health/', views.health),
]
