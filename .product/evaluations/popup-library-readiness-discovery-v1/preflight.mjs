import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export async function verifyRelease(release) {
    for (const key of ['popupSha256', 'optionsSha256', 'executableSha256'])
        if (!/^[a-f0-9]{64}$/.test(release[key] ?? ''))
            throw Error('Missing exact ' + key);
    if (!/^[a-f0-9]{40}$/.test(release.revision ?? ''))
        throw Error('Exact Git revision required');
    const revision = execFileSync('git', ['rev-parse', '--verify', release.revision + '^{commit}'], { encoding: 'utf8' }).trim();
    if (revision !== release.revision)
        throw Error('Git object mismatch');
    const source = path.resolve(release.source),
        dist = path.join(source, 'dist'),
        manifest = JSON.parse(await fs.readFile(path.join(dist, 'manifest.json'), 'utf8'));
    const file = relative => {
        const resolved = path.resolve(dist, relative.replace(/^\//, ''));
        if (!resolved.startsWith(dist + path.sep))
            throw Error('Artifact escapes dist');
        return resolved;
    };
    const popupPage = manifest.action?.default_popup,
        optionsPage = manifest.options_page ?? manifest.options_ui?.page;
    const modulePath = async (page) => {
        const html = await fs.readFile(file(page), 'utf8'),
            module = html.match(/src="([^"]+\.js)"/)?.[1];
        if (!module)
            throw Error('No module in ' + page);
        return file(module);
    };
    const popupModule = await modulePath(popupPage),
        optionsModule = await modulePath(optionsPage);
    for (const [fileName, expected] of [[popupModule, release.popupSha256], [optionsModule, release.optionsSha256]])
        if (sha(await fs.readFile(fileName)) !== expected)
            throw Error('Released module mismatch ' + fileName);
    const gitSources = {};
    for (const relative of ['src/popup/main.tsx', 'src/shared/storage/db.ts', 'src/shared/storage/promptRepository.ts']) {
        const git = execFileSync('git', ['show', revision + ':' + relative]);
        if (!git.equals(await fs.readFile(path.join(source, relative))))
            throw Error('Archive/Git source mismatch ' + relative);
        gitSources[relative] = sha(git);
    }
    const repositorySource = execFileSync('git', ['show', revision + ':src/shared/storage/promptRepository.ts'], { encoding: 'utf8' }).replace(/\s/g, '');
    const derivation = 'returnnewSet([prompt.command,...prompt.aliases].map((value)=>value.toLowerCase()));';
    if (!repositorySource.includes(derivation) || !repositorySource.includes('commandTokens:[...normalizedCommandSet(prompt)]'))
        throw Error('Stored index derivation changed; review fixture expectation before launch');
    const storedIndexDerivation = 'Ordered unique lowercase command and aliases from Git-matched normalizedCommandSet/toStoredPrompt';
    const executable = chromium.executablePath(),
        digest = createHash('sha256');
    for await (const chunk of createReadStream(executable))
        digest.update(chunk);
    if (digest.digest('hex') !== release.executableSha256)
        throw Error('Released Chromium executable mismatch');
    return {
        ...release,
        revision,
        source,
        dist,
        popupPage,
        optionsPage,
        popupModule,
        optionsModule,
        executable,
        gitSources,
        storedIndexDerivation
    };
}
