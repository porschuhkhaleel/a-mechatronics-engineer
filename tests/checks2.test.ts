import { test } from 'vitest';
import { checkRank } from './rankCheck';

test('the self check finishes every job of the junior', () => { checkRank('junior'); }, 60000);
