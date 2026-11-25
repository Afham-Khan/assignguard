<?php

namespace App\Notifications\Concerns;

use App\Services\SettingsService;
use Illuminate\Notifications\Messages\MailMessage;

/** Every AssignGuard email starts from here, so they share the sign-off with the institution's name. */
trait BrandedMail
{
    protected function mailMessage(): MailMessage
    {
        $institution = (string) app(SettingsService::class)->get('institution_name');

        return (new MailMessage)->salutation(trim('Regards, '.config('app.name').' · '.$institution, ' ·'));
    }
}
