from django.urls import path

from . import ai_preneur_api as views

urlpatterns = [
    path('event/', views.EventView.as_view()),
    path('access/', views.AccessView.as_view()),
    path('registrations/', views.RegistrationView.as_view()),
    path('registrations/status/', views.RegistrationStatusView.as_view()),
    path('participants/', views.ParticipantsView.as_view()),
    path('participants/<int:pk>/', views.ParticipantView.as_view()),
    path('check-in/', views.PublicCheckInView.as_view()),
    path('attendance/', views.StaffCheckInView.as_view()),
    path('walk-in/', views.WalkInView.as_view()),
    path('statistics/', views.StatsView.as_view()),
    path('speakers/', views.SpeakersView.as_view()),
    path('speakers/<int:pk>/', views.SpeakerView.as_view()),
    path('program/', views.ProgramView.as_view()),
    path('program/<int:pk>/', views.ProgramItemView.as_view()),
]
