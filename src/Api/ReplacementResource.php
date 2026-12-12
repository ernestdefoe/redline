<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Api;

use Carbon\Carbon;
use ErnestDefoe\Redline\Replacement;
use Flarum\Api\Context;
use Flarum\Api\Endpoint;
use Flarum\Api\Resource\AbstractDatabaseResource;
use Flarum\Api\Schema;
use Flarum\Foundation\ValidationException;
use Flarum\User\User;
use FoF\Upload\File;
use Illuminate\Database\Eloquent\Builder;
use Tobyz\JsonApiServer\Context as BaseContext;

/**
 * The `redline-replacements` type: "this upload of mine now stands in for that one".
 *
 * POST   /api/redline-replacements        {attributes.from (uuid or url), attributes.to (uuid)}
 * DELETE /api/redline-replacements/{id}   its owner
 *
 * Both files must be the actor's own, unshared images. Nothing is deleted here: see ReplacedFiles.
 *
 * @extends AbstractDatabaseResource<Replacement>
 */
class ReplacementResource extends AbstractDatabaseResource
{
    public function type(): string
    {
        return 'redline-replacements';
    }

    public function model(): string
    {
        return Replacement::class;
    }

    /** @param Builder<Replacement> $query */
    public function scope(Builder $query, BaseContext $context): void
    {
        $query->where('user_id', $context->getActor()->id);
    }

    public function endpoints(): array
    {
        return [
            Endpoint\Create::make()
                ->authenticated()
                ->can('fof-upload.upload'),
            Endpoint\Delete::make()
                ->authenticated(),
        ];
    }

    public function fields(): array
    {
        return [
            Schema\Str::make('from')
                ->requiredOnCreate()
                ->writableOnCreate()
                ->maxLength(255)
                ->visible(false)
                ->set(fn (Replacement $model, string $value, Context $context) => $model->old_file_id = $this->ownImage('from', $value, $context->getActor())->id),
            Schema\Str::make('to')
                ->requiredOnCreate()
                ->writableOnCreate()
                ->maxLength(255)
                ->visible(false)
                ->set(fn (Replacement $model, string $value, Context $context) => $model->new_file_id = $this->ownImage('to', $value, $context->getActor())->id),
            Schema\DateTime::make('createdAt')
                ->property('created_at'),
        ];
    }

    /**
     * An image the actor uploaded and did not share, by uuid. `from` may also be its address: a
     * Markdown image carries only that.
     */
    private function ownImage(string $field, string $value, User $actor): File
    {
        $file = File::query()
            ->where('actor_id', $actor->id)
            ->where('shared', false)
            ->where('type', 'like', 'image/%')
            ->where(fn (Builder $query) => $field === 'from' ? $query->where('uuid', $value)->orWhere('url', $value) : $query->where('uuid', $value))
            ->first();

        if ($file === null) {
            throw new ValidationException([$field => 'is not one of your images']);
        }

        return $file;
    }

    /** @param Context $context */
    public function creating(object $model, BaseContext $context): ?object
    {
        $model->user_id = $context->getActor()->id;
        $model->created_at = Carbon::now();

        return $model;
    }
}
