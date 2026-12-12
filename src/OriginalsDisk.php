<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline;

use Flarum\Foundation\Paths;

/** Kept originals: under storage/, never public/, so the web server has no path to them. */
class OriginalsDisk
{
    /** @return array{root: string, visibility: string} */
    public function __invoke(Paths $paths): array
    {
        return ['root' => $paths->storage.'/redline-originals', 'visibility' => 'private'];
    }
}
