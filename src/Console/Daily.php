<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Console;

use Illuminate\Console\Scheduling\Event;

class Daily
{
    public function __invoke(Event $event): void
    {
        $event->daily()->withoutOverlapping();
    }
}
