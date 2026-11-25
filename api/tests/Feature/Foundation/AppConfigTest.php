<?php

namespace Tests\Feature\Foundation;

use App\Models\User;
use App\Notifications\PasswordLink;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AppConfigTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_app_config_reflects_settings(): void
    {
        app(SettingsService::class)->setMany(['institution_name' => 'COMSATS Lahore', 'max_upload_mb' => 20, 'ai_enabled' => true]);
        config(['services.gemini.key' => 'test-key']);

        $this->getJson('/api/v1/app-config')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.app_name', 'AssignGuard')
            ->assertJsonPath('data.institution_name', 'COMSATS Lahore')
            ->assertJsonPath('data.ai_available', true)
            ->assertJsonPath('data.max_upload_mb', 20)
            ->assertJsonPath('data.default_max_file_mb', 10)
            ->assertJsonStructure(['data' => ['default_allowed_extensions', 'supported_extensions', 'display_timezone']]);
        $this->assertContains('pdf', $this->getJson('/api/v1/app-config')->json('data.supported_extensions'));
    }

    public function test_ai_is_unavailable_without_a_key_or_when_disabled(): void
    {
        config(['services.gemini.key' => null]);
        $this->getJson('/api/v1/app-config')->assertJsonPath('data.ai_available', false);

        config(['services.gemini.key' => 'test-key']);
        app(SettingsService::class)->set('ai_enabled', false);
        $this->getJson('/api/v1/app-config')->assertJsonPath('data.ai_available', false);
    }

    public function test_mail_sign_off_names_the_institution(): void
    {
        app(SettingsService::class)->set('institution_name', 'COMSATS Lahore');

        $mail = (new PasswordLink('t'))->toMail(User::factory()->create());

        $this->assertSame('Regards, AssignGuard · COMSATS Lahore', $mail->salutation);
    }
}
