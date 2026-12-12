<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Tests\unit;

use ErnestDefoe\Redline\OriginalsDisk;
use Flarum\Foundation\Paths;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

class OriginalsDiskTest extends TestCase
{
    #[Test]
    public function kept_originals_live_under_storage_where_the_web_server_cannot_reach_them(): void
    {
        $disk = (new OriginalsDisk())(new Paths(['base' => '/srv/forum', 'public' => '/srv/forum/public', 'storage' => '/srv/forum/storage']));

        $this->assertSame('/srv/forum/storage/redline-originals', $disk['root']);
        $this->assertStringStartsNotWith('/srv/forum/public', $disk['root']);
        $this->assertSame('private', $disk['visibility']);
        $this->assertArrayNotHasKey('url', $disk);
    }
}
