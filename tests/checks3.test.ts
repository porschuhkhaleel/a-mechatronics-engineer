import { test } from 'vitest';
import { checkRank } from './rankCheck';

test('the self check finishes every job of the engineer', () => { checkRank('engineer'); }, 60000);
