# Remote execution evaluation

Phase 3C uses browser runtimes only. There is no remote compiler service to configure or run. C, C++, Java, PHP, Rust and Go remain editing-only. Do not route these files to a shell, untrusted package installer, production app or realtime server.

A future deployment needs a separate execution identity, disposable isolated sandboxes without network or secrets, controlled compiler images, allowlisted arguments, cgroup or equivalent resource enforcement, reliable job termination, quotas and ephemeral storage. Verify isolation in a disposable environment before exposing any public traffic. An ordinary child process or default container is insufficient. Budget separately for an appropriate compute host, service limits, monitoring and isolation testing.
