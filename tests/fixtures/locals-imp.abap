CLASS lcl_greeting DEFINITION.

  PUBLIC SECTION.
    METHODS text
      RETURNING
        VALUE(result) TYPE string.

ENDCLASS.


CLASS lcl_greeting IMPLEMENTATION.

  METHOD text.

    result = |{ lif_words=>c_hello } a local class|.

  ENDMETHOD.

ENDCLASS.
