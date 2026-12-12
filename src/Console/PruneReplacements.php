<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Console;

use Carbon\Carbon;
use ErnestDefoe\Redline\Replacement;
use Flarum\Console\AbstractCommand;

/**
 * Replacements from drafts that were never posted. Only the record goes: the uploads are
 * fof/upload's own orphans by then, and its cleanup handles those.
 */
class PruneReplacements extends AbstractCommand
{
    protected function configure(): void
    {
        $this
            ->setName('redline:prune')
            ->setDescription('Forget image replacements from drafts that were never posted.');
    }

    protected function fire(): int
    {
        $count = Replacement::query()->where('created_at', '<', Carbon::now()->subDay())->delete();
        $this->info('Forgot '.(is_int($count) ? $count : 0).' unposted replacements.');

        return 0;
    }
}
