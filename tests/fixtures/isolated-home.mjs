// A caller's XDG directory takes precedence over the temporary HOME in tests.
delete process.env.XDG_CONFIG_HOME;
