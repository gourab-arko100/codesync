# SQLite workspace

Open a .sql file and run the script, or select SQL in Monaco and choose **Run Monaco selection**. Each run starts with a fresh private in-memory database. Include CREATE and INSERT statements alongside queries that depend on them. The worker supports SQLite joins, transactions, filters, aggregates and multi-statement scripts. It has no path to Neon or another project database.

The UI shows named columns, total rows, bounded preview rows, execution duration and errors. Download the displayed rows as CSV. CSV neutralizes formula-like text. Large output is labeled; a CSV contains only the visible bounded result. Reset clears displayed results. Reloading the workspace or starting another run discards the previous database.
