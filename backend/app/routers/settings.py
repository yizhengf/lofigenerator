from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    FalKeyUpdateRequest,
    FalKeyUpdateResponse,
    IntegrationSettingsRead,
    ProviderCredentialStatusRead,
)
from app.services.app_settings import get_fal_key_status, save_fal_key


router = APIRouter(prefix="/api/v1/settings", tags=["settings"])


@router.get("/integrations", response_model=IntegrationSettingsRead)
def get_integration_settings(db: Session = Depends(get_db)):
    fal_status = get_fal_key_status(db)
    return IntegrationSettingsRead(
        fal=ProviderCredentialStatusRead(
            configured=fal_status["configured"],
            masked_value=fal_status["masked_value"],
            source=fal_status["source"],
        )
    )


@router.put("/fal-key", response_model=FalKeyUpdateResponse)
def update_fal_key(payload: FalKeyUpdateRequest, db: Session = Depends(get_db)):
    result = save_fal_key(db, payload.api_key)
    return FalKeyUpdateResponse(
        configured=result["configured"],
        masked_value=result["masked_value"],
        source=result["source"],
        message=result["message"],
    )
