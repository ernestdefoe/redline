<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Listener;

use ErnestDefoe\Redline\Job\SettleReplacements;
use ErnestDefoe\Redline\Replacement;
use Flarum\Post\Event\Posted;
use Flarum\Post\Event\Revised;
use Illuminate\Contracts\Queue\Queue;

class QueueSettle
{
    public function __construct(private readonly Queue $queue)
    {
    }

    public function handle(Posted|Revised $event): void
    {
        // Most posts were never edited with Redline: one indexed lookup, no job.
        if (Replacement::query()->where('user_id', $event->post->user_id)->exists()) {
            $this->queue->push(new SettleReplacements($event->post->id));
        }
    }
}
