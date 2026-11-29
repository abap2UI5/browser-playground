CLASS %CLASS% DEFINITION PUBLIC CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES z2ui5_if_app.

ENDCLASS.


CLASS %CLASS% IMPLEMENTATION.

  METHOD z2ui5_if_app~main.

    IF client->check_on_init( ) = abap_false.
      RETURN.
    ENDIF.

    DATA(greeting) = NEW lcl_greeting( ).

    DATA(view) = z2ui5_cl_ui5_view_builder=>factory(
        )->ele( n = `View` ns = `mvc`
            )->a( n = `xmlns`        v = `sap.m`
            )->a( n = `xmlns:mvc`    v = `sap.ui.core.mvc`
            )->a( n = `displayBlock` v = `true` ).

    view->ele( `Page`
        )->a( n = `title` v = `Local classes`
        )->tag( `Text`
            )->a( n = `id`   v = `txtLocal`
            )->a( n = `text` v = greeting->text( ) ).

    client->view_display( view->stringify( ) ).

  ENDMETHOD.

ENDCLASS.
