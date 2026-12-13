<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline;

use Carbon\Carbon;
use Flarum\Post\Post;
use Flarum\Settings\SettingsRepositoryInterface;
use Flarum\User\User;
use FoF\Upload\Adapters\Flysystem;
use FoF\Upload\File;
use FoF\Upload\Helpers\Util;
use FoF\Upload\Repositories\FileRepository;
use Illuminate\Contracts\Filesystem\Factory;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Psr\Log\LoggerInterface;

/**
 * What happens to the picture an edit replaced, once the post holding the edit is saved.
 *
 * Nothing is removed while the member is still writing: Cancel, a closed composer or an undo must
 * leave the published post as it was. When the post is saved, each replacement whose new picture
 * the post now shows is followed back through earlier edits of the same picture, and every one
 * that no post shows any more is deleted, with its thumbnail. The member asked for it gone (that
 * is the point of covering something), so this runs whatever fof/upload's delete permissions say.
 * With "keep originals" on, the bytes move to a private disk only administrators can read.
 */
class ReplacedFiles
{
    /** How far back a chain of edits of one picture is followed. */
    private const MAX_CHAIN = 20;

    /** Pending replacements looked at per save; unposted ones are pruned daily, so this is plenty. */
    private const MAX_PENDING = 200;

    private readonly Filesystem $originals;

    public function __construct(
        private readonly Util $util,
        private readonly FileRepository $files,
        private readonly SettingsRepositoryInterface $settings,
        private readonly LoggerInterface $log,
        Factory $disks,
    ) {
        $this->originals = $disks->disk('ernestdefoe-redline-originals');
    }

    public function settle(Post $post): void
    {
        $content = (string) $post->content;
        $pending = Replacement::query()
            ->where('user_id', $post->user_id)
            ->with(['oldFile', 'newFile'])
            ->latest('id')
            ->limit(self::MAX_PENDING)
            ->get();

        if ($pending->isEmpty()) {
            return;
        }

        $byNew = $pending->keyBy('new_file_id');

        foreach ($pending as $replacement) {
            if ($this->mentions($content, $replacement->newFile)) {
                $this->settleChain($post, $replacement->newFile, $byNew, $content);
            }
        }
    }

    /** @param Collection<int, Replacement> $byNew */
    private function settleChain(Post $post, File $file, Collection $byNew, string $content): void
    {
        for ($step = 0; $step < self::MAX_CHAIN && ($replacement = $byNew->get($file->id)) !== null; $step++) {
            $old = $replacement->oldFile;
            $byNew->forget($file->id);
            $shown = $this->mentions($content, $old) || $old->posts()->where('posts.id', '!=', $post->id)->exists();

            // The record goes only once the picture has: if removing it fails, the next save retries.
            if ($shown || $this->remove($old, $post)) {
                $replacement->delete();
            }

            $file = $old;
        }
    }

    private function mentions(string $content, File $file): bool
    {
        return ($file->uuid !== '' && Str::contains($content, $file->uuid)) || Str::contains($content, $file->url);
    }

    private function remove(File $file, Post $post): bool
    {
        $adapter = $this->util->getStorageAdapterForFile($file);

        if ($adapter === null) {
            $this->log->warning('[redline] no storage adapter for replaced upload '.$file->id.'; the file is left in place');

            return false;
        }

        if ((bool) $this->settings->get('ernestdefoe-redline.keep_originals') && $adapter instanceof Flysystem) {
            $this->keep($file, $adapter, $post);
        }

        if (! $this->files->deleteFromStorage($file, $adapter)) {
            $this->log->warning('[redline] could not delete replaced upload '.$file->id.' from storage');

            return false;
        }

        $file->delete();

        return true;
    }

    private function keep(File $file, Flysystem $adapter, Post $post): void
    {
        $path = $file->actor_id.'/'.Str::random(40).'.'.$this->extension($file);
        // Streamed, so a large picture is never held in memory whole.
        $this->originals->writeStream($path, $adapter->readStream($file));

        $original = new Original();
        $original->user_id = $file->actor_id;
        $original->post_id = $post->id;
        $original->path = $path;
        $original->base_name = Str::limit($file->base_name, 250, '');
        $original->type = Str::limit($file->type, 100, '');
        $original->size = $file->size;
        $original->created_at = Carbon::now();
        $original->save();
    }

    private function extension(File $file): string
    {
        $extension = strtolower(pathinfo($file->base_name, PATHINFO_EXTENSION));

        return preg_match('/^[a-z0-9]{1,8}$/', $extension) === 1 ? $extension : 'img';
    }

    /** A member is erased: their kept originals go with them. */
    public function forgetUser(User $user): void
    {
        Original::query()->where('user_id', $user->id)->each(function (Original $original): void {
            $this->originals->delete($original->path);
            $original->delete();
        });
    }

    public function originalsDisk(): Filesystem
    {
        return $this->originals;
    }
}
