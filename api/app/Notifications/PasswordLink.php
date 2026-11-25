<?php

namespace App\Notifications;

use App\Notifications\Concerns\BrandedMail;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * Password link email, queued so creating accounts (admin, CSV imports) and "forgot password" never wait
 * on SMTP. newAccount = the account was created for the person and they choose their first password.
 */
class PasswordLink extends ResetPassword implements ShouldQueue
{
    use BrandedMail, Queueable;

    public function __construct(#[\SensitiveParameter] string $token, public readonly bool $newAccount = false)
    {
        parent::__construct($token);
        $this->afterCommit();
    }

    public function toMail($notifiable): MailMessage
    {
        $minutes = config('auth.passwords.'.config('auth.defaults.passwords').'.expire');
        $app = config('app.name');

        return $this->newAccount
            ? $this->mailMessage()
                ->subject("Your {$app} account is ready")
                ->greeting("Hello {$notifiable->name},")
                ->line("An {$app} account was created for you ({$notifiable->email}).")
                ->line('Choose your password to sign in.')
                ->action('Set your password', $this->resetUrl($notifiable))
                ->line("This link expires in {$minutes} minutes. If it expires, use \"Forgot password\" on the sign-in page.")
            : $this->mailMessage()
                ->subject("Reset your {$app} password")
                ->greeting("Hello {$notifiable->name},")
                ->line('We received a request to reset the password for your account.')
                ->action('Reset password', $this->resetUrl($notifiable))
                ->line("This link expires in {$minutes} minutes. If you did not ask for it, you can ignore this email.");
    }
}
