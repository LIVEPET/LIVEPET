from datetime import date
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator
from app.schemas.user import validate_safe_image_url


class PetBase(BaseModel):
    """Atributos compartilhados do pet."""
    nome: str = Field(..., min_length=1, max_length=100, description="Nome do pet")
    especie: str = Field(..., min_length=1, max_length=50, description="Espécie do animal (ex: Cachorro, Gato)")
    raca: Optional[str] = Field(None, max_length=80, description="Raça do animal")
    porte: Optional[str] = Field(None, max_length=20, description="Porte do animal (Pequeno, Médio, Grande)")
    sexo: Optional[str] = Field(None, max_length=20, description="Sexo do animal (Macho, Fêmea)")
    data_nascimento: Optional[date] = Field(None, description="Data de nascimento do animal")
    cor: Optional[str] = Field(None, max_length=80, description="Cor da pelagem/penas")
    peso: Optional[float] = Field(None, ge=0, description="Peso em kg")
    foto_url: Optional[str] = Field(None, description="URL ou data-url da foto do animal")
    microchip: Optional[str] = Field(None, max_length=50, description="Número de identificação do microchip do pet")

    @field_validator("foto_url")
    def check_foto_url(cls, v: Optional[str]) -> Optional[str]:
        return validate_safe_image_url(v)


class PetCreate(PetBase):
    """Schema para cadastro de um pet."""
    pass



class PetUpdate(BaseModel):
    """Schema para atualização parcial dos dados do pet."""
    nome: Optional[str] = Field(None, min_length=1, max_length=100)
    especie: Optional[str] = Field(None, min_length=1, max_length=50)
    raca: Optional[str] = Field(None, max_length=80)
    porte: Optional[str] = Field(None, max_length=20)
    sexo: Optional[str] = Field(None, max_length=20)
    data_nascimento: Optional[date] = None
    cor: Optional[str] = Field(None, max_length=80)
    peso: Optional[float] = Field(None, ge=0)
    foto_url: Optional[str] = Field(None, description="URL ou data-url da foto do animal")
    microchip: Optional[str] = Field(None, max_length=50, description="Número de identificação do microchip do pet")

    @field_validator("foto_url")
    def check_foto_url(cls, v: Optional[str]) -> Optional[str]:
        return validate_safe_image_url(v)


from app.schemas.medical_record import MedicalRecordResponse
from app.schemas.vaccine import VaccineResponse
from app.schemas.care_contact import CareContactResponse
from app.schemas.lineage import LineageResponse


class PetResponse(PetBase):
    """Schema de resposta dos dados do pet para o tutor autenticado."""
    id: int
    user_id: int
    token_publico: str
    vaccines: list[VaccineResponse] = []
    medical_records: list[MedicalRecordResponse] = []
    care_contacts: list[CareContactResponse] = []
    lineage: Optional[LineageResponse] = None

    model_config = ConfigDict(from_attributes=True)


class PetExploreResponse(BaseModel):
    """Dados de um pet que outros tutores podem ver na descoberta (MatchPet)."""
    id: int
    nome: str
    especie: str
    raca: Optional[str] = None
    foto_url: Optional[str] = None
    tutor_cidade: Optional[str] = None


class VaccinePublicSummary(BaseModel):
    """Vacina mostrada a quem lê o QR Code: só nome e data."""
    nome: str
    data_aplicacao: Optional[date] = None

    model_config = ConfigDict(from_attributes=True)


class PetPublicResponse(BaseModel):
    """
    Resposta pública do QR Code. LGPD (Lei 13.709/2018): só o básico do animal
    e o telefone usado nos botões de contato. Não acrescente nome do tutor,
    endereço, e-mail, microchip, prontuário nem outros contatos.
    """
    nome: str
    especie: str
    foto_url: Optional[str] = None
    tutor_telefone: Optional[str] = None
    vacinas_principais: list[VaccinePublicSummary] = []

    model_config = ConfigDict(from_attributes=True)
