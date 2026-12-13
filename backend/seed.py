"""Seed or reset the DEMO dataset from the command line.

    cd /app/backend && python seed.py            # idempotent seed
    cd /app/backend && python seed.py --reset    # clear demo docs, then seed again
"""

import asyncio
import sys

from lib.db import client, ensure_indexes
from lib.demo_data import clear_demo, seed_demo


async def main() -> None:
    await ensure_indexes()
    if "--reset" in sys.argv:
        print(await clear_demo())
    print(await seed_demo())
    client.close()


if __name__ == "__main__":
    asyncio.run(main())
