import re

from django import forms

from .models import SiteSettings


class SiteSettingsForm(forms.ModelForm):
    class Meta:
        model = SiteSettings
        exclude = ('id',)

    def clean(self):
        values = super().clean()
        for key in ('accent', 'background', 'footer_color'):
            color = values.get(key)
            if color and not re.fullmatch(r'#[0-9a-fA-F]{6}', color):
                self.add_error(key, 'Use a six-digit hex color.')
        return values
