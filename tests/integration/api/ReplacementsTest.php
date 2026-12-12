<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Tests\integration\api;

use Carbon\Carbon;
use Flarum\Foundation\Paths;
use Flarum\Testing\integration\RetrievesAuthorizedUsers;
use Flarum\Testing\integration\TestCase;
use PHPUnit\Framework\Attributes\Test;
use Psr\Http\Message\ResponseInterface;

/**
 * Members: 1 admin, 2 the editor, 3 another member. Files 1–4 are member 2's images (stored by
 * fof/upload's local adapter), file 5 is member 3's.
 */
class ReplacementsTest extends TestCase
{
    use RetrievesAuthorizedUsers;

    protected function setUp(): void
    {
        parent::setUp();

        $this->extension('fof-upload', 'ernestdefoe-redline');
        $this->setting('allow_post_editing', '-1');

        $files = [];
        foreach ([1 => 2, 2 => 2, 3 => 2, 4 => 2, 5 => 3] as $id => $owner) {
            $files[] = [
                'id' => $id, 'actor_id' => $owner, 'base_name' => "shot-$id.png", 'path' => "2026-12-13/shot-$id.png",
                'url' => "http://localhost/assets/files/2026-12-13/shot-$id.png", 'type' => 'image/png', 'size' => 4,
                'upload_method' => 'local', 'uuid' => "uuid-$id", 'shared' => 0, 'created_at' => Carbon::now(),
                'thumbnail_path' => "2026-12-13/shot-$id-thumb.png",
            ];
        }

        $this->prepareDatabase([
            'users' => [$this->normalUser(), ['id' => 3, 'username' => 'other', 'email' => 'other@machine.local', 'is_email_confirmed' => 1, 'password' => 'x']],
            'discussions' => [
                ['id' => 1, 'title' => 'Settings', 'slug' => 'settings', 'user_id' => 2, 'created_at' => Carbon::now(), 'first_post_id' => 1, 'comment_count' => 2, 'last_post_number' => 2],
            ],
            'posts' => [
                ['id' => 1, 'discussion_id' => 1, 'user_id' => 2, 'type' => 'comment', 'number' => 1, 'created_at' => Carbon::now(), 'content' => '<t><p>Start</p></t>'],
                ['id' => 2, 'discussion_id' => 1, 'user_id' => 2, 'type' => 'comment', 'number' => 2, 'created_at' => Carbon::now(), 'content' => '<t><p>Older post</p></t>'],
            ],
            'fof_upload_files' => $files,
            'group_permission' => [['permission' => 'fof-upload.upload', 'group_id' => 3], ['permission' => 'postWithoutThrottle', 'group_id' => 3]],
        ]);
    }

    private function disk(string $path): string
    {
        return $this->app()->getContainer()->make(Paths::class)->public.'/assets/files/'.$path;
    }

    private function store(int $id): void
    {
        foreach (["shot-$id.png", "shot-$id-thumb.png"] as $name) {
            $dir = dirname($this->disk("2026-12-13/$name"));
            is_dir($dir) || mkdir($dir, 0777, true);
            file_put_contents($this->disk("2026-12-13/$name"), 'PNG'.$id);
        }
    }

    private function replace(int $as, string $from, string $to): ResponseInterface
    {
        return $this->send($this->request('POST', '/api/redline-replacements', [
            'authenticatedAs' => $as,
            'json' => ['data' => ['type' => 'redline-replacements', 'attributes' => ['from' => $from, 'to' => $to]]],
        ]));
    }

    private function editPost(int $post, string $content): ResponseInterface
    {
        return $this->send($this->request('PATCH', "/api/posts/$post", [
            'authenticatedAs' => 2,
            'json' => ['data' => ['type' => 'posts', 'id' => (string) $post, 'attributes' => ['content' => $content]]],
        ]));
    }

    private function preview(int $id): string
    {
        return "[upl-image-preview uuid=uuid-$id url=http://localhost/assets/files/2026-12-13/shot-$id.png]";
    }

    #[Test]
    public function only_your_own_images_can_be_replaced(): void
    {
        $this->assertSame(201, $this->replace(2, 'uuid-1', 'uuid-2')->getStatusCode());
        $this->assertSame(201, $this->replace(2, 'http://localhost/assets/files/2026-12-13/shot-3.png', 'uuid-4')->getStatusCode());
        $this->assertSame(422, $this->replace(2, 'uuid-5', 'uuid-2')->getStatusCode(), 'another member\'s file');
        $this->assertSame(422, $this->replace(3, 'uuid-1', 'uuid-5')->getStatusCode(), 'another member\'s file');
        $this->assertSame(422, $this->replace(2, 'uuid-1', 'http://localhost/assets/files/2026-12-13/shot-2.png')->getStatusCode(), 'to is a uuid only');
        $this->assertSame(2, $this->database()->table('redline_replacements')->count());
    }

    #[Test]
    public function saving_the_post_deletes_the_replaced_image_and_its_thumbnail(): void
    {
        $this->store(1);
        $this->store(2);
        $this->assertSame(200, $this->editPost(1, 'Before: '.$this->preview(1))->getStatusCode());

        $this->assertSame(201, $this->replace(2, 'uuid-1', 'uuid-2')->getStatusCode());
        $this->assertFileExists($this->disk('2026-12-13/shot-1.png'), 'nothing goes before the post is saved');

        $response = $this->editPost(1, 'After: '.$this->preview(2));
        $this->assertSame(200, $response->getStatusCode(), (string) $response->getBody());

        $this->assertFileDoesNotExist($this->disk('2026-12-13/shot-1.png'));
        $this->assertFileDoesNotExist($this->disk('2026-12-13/shot-1-thumb.png'));
        $this->assertNull($this->database()->table('fof_upload_files')->find(1));
        $this->assertFileExists($this->disk('2026-12-13/shot-2.png'));
        $this->assertSame(0, $this->database()->table('redline_replacements')->count());
        $this->assertSame(0, $this->database()->table('redline_originals')->count());
    }

    #[Test]
    public function an_image_another_post_still_shows_is_kept(): void
    {
        $this->store(1);
        $this->editPost(2, 'Older: '.$this->preview(1));
        $this->editPost(1, 'Before: '.$this->preview(1));
        $this->replace(2, 'uuid-1', 'uuid-2');

        $this->editPost(1, 'After: '.$this->preview(2));

        $this->assertFileExists($this->disk('2026-12-13/shot-1.png'));
        $this->assertNotNull($this->database()->table('fof_upload_files')->find(1));
    }

    #[Test]
    public function a_chain_of_edits_is_followed_back_and_an_undo_keeps_what_the_post_shows(): void
    {
        foreach ([1, 2, 3, 4] as $id) {
            $this->store($id);
        }

        // 1 → 2 → 3 and the post ends on 3: 1 and 2 go.
        $this->replace(2, 'uuid-1', 'uuid-2');
        $this->replace(2, 'uuid-2', 'uuid-3');
        $this->editPost(1, $this->preview(3));
        $this->assertNull($this->database()->table('fof_upload_files')->find(1));
        $this->assertNull($this->database()->table('fof_upload_files')->find(2));
        $this->assertFileExists($this->disk('2026-12-13/shot-3.png'));

        // 3 → 4, then undone back to 3: 3 stays, and nothing else is touched.
        $this->replace(2, 'uuid-3', 'uuid-4');
        $this->editPost(1, 'Undone: '.$this->preview(3));
        $this->assertFileExists($this->disk('2026-12-13/shot-3.png'));
        $this->assertFileExists($this->disk('2026-12-13/shot-4.png'));
        $this->assertSame(1, $this->database()->table('redline_replacements')->count());
    }

    #[Test]
    public function kept_originals_move_to_the_private_disk_and_only_admins_can_read_them(): void
    {
        $this->setting('ernestdefoe-redline.keep_originals', true);
        $this->store(1);
        $this->replace(2, 'uuid-1', 'uuid-2');
        $this->editPost(1, $this->preview(2));

        $this->assertFileDoesNotExist($this->disk('2026-12-13/shot-1.png'), 'not left at its public address');
        $original = $this->database()->table('redline_originals')->first();
        $this->assertNotNull($original);
        $this->assertSame(2, (int) $original->user_id);
        $this->assertSame(1, (int) $original->post_id);
        $private = $this->app()->getContainer()->make(Paths::class)->storage.'/redline-originals/'.$original->path;
        $this->assertFileExists($private);
        $this->assertStringNotContainsString('/public/', $private);

        foreach ([2, 3] as $member) {
            $this->assertSame(403, $this->send($this->request('GET', '/api/redline-originals', ['authenticatedAs' => $member]))->getStatusCode());
            $this->assertSame(403, $this->send($this->request('GET', "/api/redline-originals/{$original->id}/download", ['authenticatedAs' => $member]))->getStatusCode());
        }
        $this->assertSame(403, $this->send($this->request('GET', '/api/redline-originals'))->getStatusCode(), 'a guest');

        $list = $this->send($this->request('GET', '/api/redline-originals', ['authenticatedAs' => 1]));
        $this->assertSame(200, $list->getStatusCode(), (string) $list->getBody());
        $download = $this->send($this->request('GET', "/api/redline-originals/{$original->id}/download", ['authenticatedAs' => 1]));
        $this->assertSame(200, $download->getStatusCode());
        $this->assertSame('PNG1', (string) $download->getBody());
        $this->assertStringContainsString('attachment', $download->getHeaderLine('Content-Disposition'));

        $this->assertSame(204, $this->send($this->request('DELETE', "/api/redline-originals/{$original->id}", ['authenticatedAs' => 1]))->getStatusCode());
        $this->assertFileDoesNotExist($private);
    }

    #[Test]
    public function deleting_a_member_deletes_their_kept_originals(): void
    {
        $this->setting('ernestdefoe-redline.keep_originals', true);
        $this->store(1);
        $this->replace(2, 'uuid-1', 'uuid-2');
        $this->editPost(1, $this->preview(2));
        $path = $this->database()->table('redline_originals')->value('path');
        $private = $this->app()->getContainer()->make(Paths::class)->storage.'/redline-originals/'.$path;
        $this->assertFileExists($private);

        $this->assertSame(204, $this->send($this->request('DELETE', '/api/users/2', ['authenticatedAs' => 1]))->getStatusCode());

        $this->assertFileDoesNotExist($private);
        $this->assertSame(0, $this->database()->table('redline_originals')->count());
    }

    #[Test]
    public function a_hostile_file_name_cannot_break_the_download_headers(): void
    {
        $storage = $this->app()->getContainer()->make(Paths::class)->storage.'/redline-originals/2';
        is_dir($storage) || mkdir($storage, 0777, true);
        file_put_contents($storage.'/x.png', 'PNG');
        $this->database()->table('redline_originals')->insert([
            'id' => 7, 'user_id' => 2, 'path' => '2/x.png', 'base_name' => "a\"\r\nX-Evil: 1;\".png",
            'type' => 'image/png', 'size' => 3, 'created_at' => Carbon::now(),
        ]);

        $download = $this->send($this->request('GET', '/api/redline-originals/7/download', ['authenticatedAs' => 1]));

        $this->assertSame(200, $download->getStatusCode());
        $this->assertSame('', $download->getHeaderLine('X-Evil'));
        $this->assertStringStartsWith('attachment; filename="a_X-Evil_ 1_.png"; filename*=UTF-8\'\'', $download->getHeaderLine('Content-Disposition'));
        $this->assertSame('nosniff', $download->getHeaderLine('X-Content-Type-Options'));
    }
}
