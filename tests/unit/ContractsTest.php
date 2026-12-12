<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Tests\unit;

use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

/**
 * What Redline's browser code relies on in other extensions' bundles. composer.lock isn't kept,
 * so every CI run installs their newest 2.x: a rename on their side fails here, not on a forum.
 */
class ContractsTest extends TestCase
{
    private function dist(string $path): string
    {
        $file = __DIR__.'/../../vendor/'.$path;
        $this->assertFileExists($file);

        return (string) file_get_contents($file);
    }

    #[Test]
    public function fof_upload_still_exports_its_uploader_with_an_upload_method(): void
    {
        $forum = $this->dist('fof/upload/js/dist/forum.js');

        // Edit-before-insert overrides 'ext:fof/upload/forum/handler/Uploader' → upload(files, addBBcode).
        $this->assertStringContainsString('reg.add("fof-upload","forum/handler/Uploader"', $forum);
        $this->assertMatchesRegularExpression('/\bupload\(\w+,\w+\)\{/', $forum);
        // The fof/upload tags our token parser reads and rewrites.
        $this->assertStringContainsString('upl-image-preview', (string) file_get_contents(__DIR__.'/../../vendor/fof/upload/src/Templates/ImagePreviewTemplate.php'));
    }

    #[Test]
    public function fof_rich_text_still_has_the_nodes_and_the_editor_handle_we_use(): void
    {
        $driver = $this->dist('fof/rich-text/js/dist/common/tiptap/TiptapEditorDriver.js');
        $forum = $this->dist('fof/rich-text/js/dist/forum.js');

        // The upload node and its one attribute: the chip swaps `bbcode` on it.
        $this->assertStringContainsString('name:"fofUploadImage"', $driver);
        $this->assertStringContainsString('bbcode:{default', $driver);
        // The TipTap editor the chip binds to, on the TextEditor.
        $this->assertStringContainsString('tiptapEditor', $forum);
    }
}
