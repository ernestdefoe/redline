<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Api;

use ErnestDefoe\Redline\Original;
use ErnestDefoe\Redline\ReplacedFiles;
use Flarum\Api\Context;
use Flarum\Api\Endpoint;
use Flarum\Api\Resource\AbstractDatabaseResource;
use Flarum\Api\Schema;
use Flarum\Api\Sort\SortColumn;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Laminas\Diactoros\Response;
use Laminas\Diactoros\Stream;
use Tobyz\JsonApiServer\Context as BaseContext;

/**
 * The `redline-originals` type: pictures kept from before an edit. Administrators only, every
 * endpoint: the member who covered something asked for it gone, so not even they see it again.
 *
 * GET    /api/redline-originals                 newest first, with the member and the post
 * GET    /api/redline-originals/{id}/download   the picture itself
 * DELETE /api/redline-originals/{id}
 *
 * @extends AbstractDatabaseResource<Original>
 */
class OriginalResource extends AbstractDatabaseResource
{
    public function __construct(private readonly ReplacedFiles $files)
    {
    }

    public function type(): string
    {
        return 'redline-originals';
    }

    public function model(): string
    {
        return Original::class;
    }

    public function endpoints(): array
    {
        return [
            Endpoint\Index::make()
                ->admin()
                ->defaultInclude(['user'])
                // The members' groups too: the user serializer reads them, once per member otherwise.
                ->eagerLoad(['user.groups'])
                ->defaultSort('-createdAt')
                ->paginate(20, 50),
            Endpoint\Endpoint::make('download')
                ->route('GET', '/{id}/download')
                ->admin()
                ->action(fn (Context $context): mixed => $context->model)
                ->response(function (Context $context, mixed $original): Response {
                    $stream = $original instanceof Original ? $this->files->originalsDisk()->readStream($original->path) : null;

                    if ($stream === null) {
                        throw new ModelNotFoundException();
                    }

                    return new Response(new Stream($stream), 200, [
                        'Content-Type' => $original->type,
                        'Content-Disposition' => $this->disposition($original->base_name),
                        'X-Content-Type-Options' => 'nosniff',
                        'Cache-Control' => 'private, no-store',
                    ]);
                }),
            Endpoint\Delete::make()
                ->admin(),
        ];
    }

    /**
     * The member chose that file name: plain ASCII for the quoted form (no quotes, slashes or
     * control characters can break out of it) and the real name, encoded, beside it.
     */
    private function disposition(string $name): string
    {
        $ascii = preg_replace('/[^A-Za-z0-9._ -]+/', '_', $name) ?? 'picture';

        return 'attachment; filename="'.($ascii === '' ? 'picture' : $ascii).'"; filename*=UTF-8\'\''.rawurlencode($name);
    }

    public function fields(): array
    {
        return [
            Schema\Str::make('baseName')
                ->property('base_name'),
            Schema\Str::make('type'),
            Schema\Integer::make('size'),
            Schema\Integer::make('postId')
                ->property('post_id')
                ->nullable(),
            Schema\DateTime::make('createdAt')
                ->property('created_at'),
            Schema\Relationship\ToOne::make('user')
                ->type('users')
                ->includable(),
        ];
    }

    /** @return list<SortColumn> */
    public function sorts(): array
    {
        return [
            SortColumn::make('createdAt'),
        ];
    }

    /** The row is gone: the picture goes with it. */
    public function deleted(object $model, BaseContext $context): void
    {
        if ($model instanceof Original) {
            $this->files->originalsDisk()->delete($model->path);
        }
    }
}
