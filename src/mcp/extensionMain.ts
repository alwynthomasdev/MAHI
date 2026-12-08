import { startStdioServer } from './stdioMain';

/**
 * Bundle entry for the Claude Desktop extension. Starts unconditionally: Claude
 * Desktop loads it through its own wrapper (a UtilityProcess), so checks like
 * `require.main === module` are not reliable there.
 */
startStdioServer().catch((e) => {
  console.error('[mahi] MCP server failed:', e);
  process.exit(1);
});
