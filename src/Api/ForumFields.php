<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Api;

use Flarum\Api\Context;
use Flarum\Api\Schema;
use Flarum\Settings\SettingsRepositoryInterface;

/** What the forum payload carries for us. The actor's groups and the settings are already loaded: no query. */
class ForumFields
{
    public function __construct(private readonly SettingsRepositoryInterface $settings)
    {
    }

    /** @return list<Schema\Attribute> */
    public function __invoke(): array
    {
        return [
            Schema\Boolean::make('redlineCanEdit')
                ->get(fn (object $forum, Context $context): bool => $context->getActor()->can('fof-upload.upload')),
            // fof/upload's own limit, in kB, so the editor can say so before uploading.
            Schema\Integer::make('redlineMaxSize')
                ->visible(fn (object $forum, Context $context): bool => $context->getActor()->can('fof-upload.upload'))
                ->get(fn (): int => is_numeric($size = $this->settings->get('fof-upload.maxFileSize')) ? (int) $size : 2048),
        ];
    }
}
