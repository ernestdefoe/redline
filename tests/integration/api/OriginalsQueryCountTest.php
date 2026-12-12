<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Tests\integration\api;

use Carbon\Carbon;
use ErnestDefoe\FlarumDevKit\AssertsQueryCount;
use Flarum\Testing\integration\TestCase;
use PHPUnit\Framework\Attributes\Test;

/** The kept-originals list (administrators only) costs the same for 1 picture or 20, each from its own member. */
class OriginalsQueryCountTest extends TestCase
{
    use AssertsQueryCount;

    protected function setUp(): void
    {
        parent::setUp();

        $this->extension('fof-upload', 'ernestdefoe-redline');
    }

    #[Test]
    public function listing_originals_does_not_query_per_picture(): void
    {
        $counts = $this->assertQueryCountStable(
            seed: function (int $count, int $existing): void {
                for ($i = $existing + 1; $i <= $count; $i++) {
                    $userId = 100 + $i;
                    $this->database()->table('users')->insert(['id' => $userId, 'username' => "member$i", 'email' => "member$i@machine.local", 'is_email_confirmed' => 1, 'password' => 'x', 'joined_at' => Carbon::now()]);
                    $this->database()->table('redline_originals')->insert(['user_id' => $userId, 'path' => "$userId/x.png", 'base_name' => "shot-$i.png", 'type' => 'image/png', 'size' => 10, 'created_at' => Carbon::now()]);
                }
            },
            makeRequest: fn (?int $actor) => $this->request('GET', '/api/redline-originals', ['authenticatedAs' => $actor]),
            // Administrators only: a guest is refused before any query that could grow.
            actors: [1],
        );

        $this->assertSame(['user 1'], array_keys($counts));
    }
}
