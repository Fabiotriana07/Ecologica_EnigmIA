from fastapi import APIRouter, Depends, File, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import client_ip, get_current_user
from app.api.v1.auth import clear_refresh_cookie, session_response
from app.core.database import get_db
from app.core.rate_limit import limiter, user_key
from app.models.user import User
from app.schemas.auth import ChangePasswordIn, DeleteAccountIn, TokenOut
from app.schemas.user import UserMe, UserUpdate
from app.services import auth as auth_service
from app.services import users as users_service

router = APIRouter(prefix="/users", tags=["usuarios"])


@router.get("/me", response_model=UserMe, summary="Mi perfil")
def get_me(user: User = Depends(get_current_user)) -> User:
    return user


@router.patch("/me", response_model=UserMe, summary="Actualizar mi perfil")
def update_me(
    data: UserUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> User:
    return users_service.update_me(db, user, data)


@router.post(
    "/me/password",
    response_model=TokenOut,
    summary="Cambiar mi contraseña (cierra las demás sesiones y renueva esta)",
)
def change_password(
    request: Request,
    response: Response,
    data: ChangePasswordIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TokenOut:
    auth_service.change_password(db, user, data.current_password, data.new_password)
    session = auth_service.issue_session(
        db, user, request.headers.get("user-agent"), client_ip(request)
    )
    db.commit()
    return session_response(response, session)


@router.put("/me/avatar", response_model=UserMe, summary="Subir mi foto de perfil")
@limiter.limit("10/minute", key_func=user_key)
def upload_avatar(
    request: Request,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    return users_service.set_avatar(db, user, file.file)


@router.delete("/me/avatar", response_model=UserMe, summary="Quitar mi foto de perfil")
def delete_avatar(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
    return users_service.remove_avatar(db, user)


@router.delete(
    "/me",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar mi cuenta (anonimiza los datos)",
)
def delete_me(
    data: DeleteAccountIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    users_service.delete_account(db, user, data.password)
    res = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_refresh_cookie(res)
    return res
