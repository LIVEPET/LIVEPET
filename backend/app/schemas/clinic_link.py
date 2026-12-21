from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class ClinicPetLinkCreate(BaseModel):
    pet_identifier: str = Field(..., min_length=1, max_length=100, description="Código (token público) completo do pet na LivePet")
    local_patient_id: Optional[str] = Field(None, max_length=100, description="ID do paciente local da clínica")
    mensagem: Optional[str] = Field(None, max_length=500, description="Mensagem opcional de solicitação ao tutor")


class ClinicPetLinkAction(BaseModel):
    acao: str = Field(..., pattern="^(aprovar|recusar)$", description="Ação do tutor: 'aprovar' ou 'recusar'")


class ClinicPetLinkResponse(BaseModel):
    id: int
    clinic_id: int
    clinic_name: str
    # pet_id, raça, foto e nome do tutor só saem para a clínica depois de "aprovado".
    pet_id: Optional[int] = None
    pet_name: str
    pet_species: Optional[str] = None
    pet_breed: Optional[str] = None
    pet_photo: Optional[str] = None
    tutor_name: Optional[str] = None
    local_patient_id: Optional[str] = None
    status: str
    mensagem: Optional[str] = None
    criado_em: datetime
    atualizado_em: datetime

    model_config = ConfigDict(from_attributes=True)
