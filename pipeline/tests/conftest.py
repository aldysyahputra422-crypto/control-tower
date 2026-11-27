from pathlib import Path

import pandas as pd
import pytest

from pipeline.dataco import load_dataco

FIXTURE = Path(__file__).parent / "fixtures" / "dataco_sample.csv"


@pytest.fixture
def sample_df() -> pd.DataFrame:
    return load_dataco(FIXTURE)
