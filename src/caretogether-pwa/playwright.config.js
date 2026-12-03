import { defineConfig, devices } from '@playwright/test';
import { AUTH_FILE } from './playwright_test/support/constants';
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
const BROWSER_EXECUTABLE_PATH = process.env.PLAYWRIGHT_BROWSER_EXECUTABLE_PATH;
export default defineConfig({
    testDir: './playwright_test',
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: [['html'], ['list']],
    use: {
        baseURL: BASE_URL,
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
        launchOptions: BROWSER_EXECUTABLE_PATH
            ? { executablePath: BROWSER_EXECUTABLE_PATH }
            : undefined,
    },
    projects: [
        {
            name: 'setup',
            testMatch: /.*\.setup\.ts/,
            use: {
                ...devices['Desktop Chrome'],
                video: 'off',
            },
        },
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'],
                storageState: AUTH_FILE,
            },
            dependencies: ['setup'],
        },
    ],
});
