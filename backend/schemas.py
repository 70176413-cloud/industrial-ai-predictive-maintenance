from typing import Literal, Optional
from pydantic import BaseModel, Field, ConfigDict


class _Base(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")


class FailureInput(_Base):
    machine_type: Literal["L", "M", "H"]
    air_temperature: float = Field(ge=250, le=400, description="Air temperature [K]")
    process_temperature: float = Field(ge=250, le=420, description="Process temperature [K]")
    rotational_speed: float = Field(gt=0, le=10000, description="Rotational speed [rpm]")
    torque: float = Field(ge=0, le=300, description="Torque [Nm]")
    tool_wear: float = Field(ge=0, le=1000, description="Tool wear [min]")
    model: Optional[str] = Field(default="Random Forest", description="Binary classifier to use")


class TorqueInput(_Base):
    air_temperature: float = Field(ge=250, le=400)
    process_temperature: float = Field(ge=250, le=420)
    rotational_speed: float = Field(gt=0, le=10000)
    tool_wear: float = Field(ge=0, le=1000)
